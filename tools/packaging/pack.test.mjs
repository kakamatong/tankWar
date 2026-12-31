/**
 * @file pack.test.mjs
 * @description 打包自动化执行器的单元测试，不访问网络、不调用 Cocos Creator、不上传微信。
 * @category 打包自动化
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {
    DEFAULT_CONFIG_PATH,
    PROJECT_ROOT,
    createPackPlan,
    listRemoteFiles,
    parseJsonc,
    preflightEnvironment,
    prepareWechatUploadDir,
    runPool,
    sleep,
    stripJsonComments,
    validateArtifact,
    validateVersion,
} from "./core.mjs";
import { uploadRemoteFiles, verifyRemoteFiles } from "./oss.mjs";
import { buildCiRequest, buildDevtoolsArgs } from "./wechat.mjs";
import { parseArguments } from "./pack.mjs";

/**
 * @constant {string} TEST_APPID - 测试用假 AppID，禁止在这里写入真实的小游戏 AppID。
 */
const TEST_APPID = "wx0000000000000000";

/**
 * @description 创建一套隔离的临时项目，写入最小可用的配置和构建模板。
 * @param {import('node:test').TestContext} t - 测试上下文，用于自动清理。
 * @param {object} [options] - 可选的配置修改函数。
 * @returns {Promise<{root: string, configPath: string, templatePath: string, config: Record<string, any>, template: Record<string, any>}>} 测试夹具。
 */
async function createFixture(t, { mutateConfig = null, mutateTemplate = null } = {}) {
    const buildRoot = path.join(PROJECT_ROOT, "build");
    await fs.mkdir(buildRoot, { recursive: true });
    const root = await fs.mkdtemp(path.join(buildRoot, ".packaging-test-"));
    t.after(async () => {
        await fs.rm(root, { recursive: true, force: true });
    });
    const template = {
        name: "tankWar",
        server: "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/game20001/v0.0.1",
        platform: "wechatgame",
        buildPath: "project://build",
        debug: false,
        md5Cache: true,
        outputName: "wechatgame-001",
        taskName: "wechatgame-001",
        startScene: "scene-start",
        scenes: [{ url: "db://assets/scene.scene", uuid: "scene-start" }],
        packages: {
            wechatgame: {
                orientation: "landscapeRight",
                appid: TEST_APPID,
                buildOpenDataContextTemplate: true,
                separateEngine: true,
                highPerformanceMode: false,
            },
        },
    };
    const config = {
        schemaVersion: 1,
        release: { version: "0.0.2", description: "tankWar {{version}} 自动构建" },
        cocos: {
            executable: "tools/CocosCreator.exe",
            version: "3.8.8",
            buildConfigTemplate: "tools/packaging/buildConfig/buildConfig_wechatgame.json",
            expectedRemoteBundles: ["resources", "fgui"],
        },
        oss: {
            region: "oss-cn-hangzhou",
            bucket: "qiudaoyu-miniapp",
            secure: true,
            publicBaseUrl: "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com",
            objectPrefix: "game20001/v{{version}}/",
            sourceDir: "remote",
            credentials: { accessKeyId: "test-access-key", accessKeySecret: "test-secret-key" },
            upload: {
                cacheControl: "public, max-age=31536000, immutable",
                concurrency: 2,
                multipartThresholdBytes: 128,
                partSizeBytes: 102400,
            },
            verify: { allObjects: true, concurrency: 2 },
        },
        wechat: {
            projectType: "miniGame",
            uploader: "miniprogram-ci",
            privateKeyPath: "tools/package-private-keys/test.key",
            robot: 2,
            threads: 2,
            compileSettings: null,
            devtoolsCli: { executable: "tools/WeChatDevTools/cli.bat", port: null },
        },
    };
    mutateConfig?.(config);
    mutateTemplate?.(template);
    const templatePath = path.join(root, "tools", "packaging", "buildConfig", "buildConfig_wechatgame.json");
    const configPath = path.join(root, "tools", "packaging", "packaging.config.jsonc");
    await fs.mkdir(path.dirname(templatePath), { recursive: true });
    await fs.mkdir(path.dirname(configPath), { recursive: true });
    await fs.mkdir(path.join(root, "tools", "package-private-keys"), { recursive: true });
    await fs.writeFile(path.join(root, "package.json"), JSON.stringify({ name: "pack-test", creator: { version: "3.8.8" } }, null, 4));
    await fs.writeFile(templatePath, JSON.stringify(template, null, 4));
    await fs.writeFile(configPath, JSON.stringify(config, null, 4));
    return { root, configPath, templatePath, config, template };
}

/**
 * @description 基于测试夹具加载打包计划。
 * @param {Awaited<ReturnType<typeof createFixture>>} fixture - 测试夹具。
 * @param {object} [options] - 覆盖选项。
 * @returns {Promise<Record<string, any>>} 打包计划。
 */
function loadPlan(fixture, options = {}) {
    return createPackPlan({ configPath: fixture.configPath, projectRoot: fixture.root, ...options });
}

/**
 * @description 写入一份最小可用的构建产物，用于校验类测试。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {object} [options] - 覆盖产物内容。
 * @returns {Promise<void>}
 */
async function writeArtifact(plan, options = {}) {
    const {
        server = plan.oss.remoteUrl,
        appid = plan.appid,
        remoteBundles = plan.expectedRemoteBundles,
        writeSettings = true,
        writeRemote = true,
    } = options;
    await fs.rm(plan.artifactDir, { recursive: true, force: true });
    await fs.mkdir(path.join(plan.artifactDir, "src"), { recursive: true });
    await fs.writeFile(path.join(plan.artifactDir, "project.config.json"), JSON.stringify({ appid, compileType: "game", projectname: "tankWar" }));
    await fs.writeFile(path.join(plan.artifactDir, "game.json"), JSON.stringify({ deviceOrientation: "landscapeRight" }));
    await fs.writeFile(path.join(plan.artifactDir, "game.js"), "// 测试入口\n");
    if (writeSettings) {
        await fs.writeFile(
            path.join(plan.artifactDir, "src", "settings.test.json"),
            JSON.stringify({ assets: { server: `${server}/`, remoteBundles } })
        );
    }
    if (writeRemote) {
        for (const bundle of remoteBundles) {
            const bundleDir = path.join(plan.oss.sourceDirPath, bundle);
            await fs.mkdir(bundleDir, { recursive: true });
            await fs.writeFile(path.join(bundleDir, "config.json"), JSON.stringify({ bundle }));
        }
        await fs.writeFile(path.join(plan.oss.sourceDirPath, "resources", "import.json"), JSON.stringify({ ok: true }));
    }
}

test("JSONC 去注释会保留字符串中的 URL，并避免错误信息泄露原文", () => {
    const text = [
        "// 行注释",
        "{",
        "    \"url\": \"https://example.com/a//b\", // 行尾注释",
        "    /* 块注释 */",
        "    \"value\": 1",
        "}",
    ].join("\n");
    assert.deepEqual(JSON.parse(stripJsonComments(text)), { url: "https://example.com/a//b", value: 1 });
    assert.throws(() => parseJsonc("{\"accessKeySecret\":\"SUPERSECRET\",}", "测试配置"), (error) => {
        return error.message.includes("测试配置 解析失败") && !error.message.includes("SUPERSECRET");
    });
});

test("打包计划读取模板，只替换运行副本的 server", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    assert.equal(plan.version, "0.0.2");
    assert.equal(plan.description, "tankWar 0.0.2 自动构建");
    assert.equal(plan.oss.prefix, "game20001/v0.0.2");
    assert.equal(plan.oss.uploadPrefix, "game20001/v0.0.2/remote");
    assert.equal(plan.oss.remoteUrl, "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/game20001/v0.0.2");
    assert.equal(plan.generatedConfig.server, plan.oss.remoteUrl);
    const { server: ignoredTemplateServer, ...templateRest } = fixture.template;
    const { server: ignoredGeneratedServer, ...generatedRest } = plan.generatedConfig;
    assert.deepEqual(generatedRest, templateRest);
    assert.equal(JSON.parse(await fs.readFile(fixture.templatePath, "utf8")).server, fixture.template.server);
    assert.equal(plan.artifactDir, path.join(fixture.root, "build", "wechatgame-001"));
    assert.equal(plan.generatedConfigPath, path.join(fixture.root, "build", "automation", "wechatgame.build.json"));
    assert.equal(plan.appid, TEST_APPID);
});

test("命令行版本号覆盖配置并同步到 OSS 地址和微信备注", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture, { versionOverride: "1.2.3-beta.1" });
    assert.equal(plan.version, "1.2.3-beta.1");
    assert.equal(plan.oss.prefix, "game20001/v1.2.3-beta.1");
    assert.equal(plan.oss.uploadPrefix, "game20001/v1.2.3-beta.1/remote");
    assert.equal(plan.oss.remoteUrl, "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/game20001/v1.2.3-beta.1");
    assert.equal(plan.description, "tankWar 1.2.3-beta.1 自动构建");
    assert.equal(plan.config.release.version, "0.0.2");
    assert.equal(validateVersion("0.0.2"), "0.0.2");
    for (const invalid of ["v0.0.2", "0.0", "latest", "1.0.0 "]) {
        assert.throws(() => validateVersion(invalid), /语义化版本/);
    }
});

test("缺少版本占位符或模板平台不正确时拒绝生成计划", async (t) => {
    const fixtureWithoutVersion = await createFixture(t, {
        mutateConfig: (config) => {
            config.oss.objectPrefix = "game20001/latest/";
        },
    });
    await assert.rejects(loadPlan(fixtureWithoutVersion), /必须包含 \{\{version\}\}/);
    const fixtureWrongPlatform = await createFixture(t, {
        mutateTemplate: (template) => {
            template.platform = "web-mobile";
        },
    });
    await assert.rejects(loadPlan(fixtureWrongPlatform), /platform 必须为 wechatgame/);
    const fixtureMisplacedOpenDataContext = await createFixture(t);
    await fs.mkdir(path.join(fixtureMisplacedOpenDataContext.root, "build-templates", "openDataContext"), { recursive: true });
    await assert.rejects(loadPlan(fixtureMisplacedOpenDataContext), /build-templates\/openDataContext 不会被 Cocos 自动应用/);
    const fixtureWrongSourceDir = await createFixture(t, {
        mutateConfig: (config) => {
            config.oss.sourceDir = "assets";
        },
    });
    await assert.rejects(loadPlan(fixtureWrongSourceDir), /远程资源目录固定为 remote/);
});

test("远程文件清单按相对路径生成 OSS Key、URL，并正确编码中文和空格", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    await writeArtifact(plan);
    const extraFile = path.join(plan.oss.sourceDirPath, "resources", "测试 文件.json");
    await fs.writeFile(extraFile, "{}");
    const files = await listRemoteFiles(plan);
    assert.ok(files.length >= 4);
    assert.deepEqual(
        files.map((file) => file.relativePath),
        [...files.map((file) => file.relativePath)].sort((left, right) => left.localeCompare(right))
    );
    const special = files.find((file) => file.relativePath === "resources/测试 文件.json");
    assert.ok(special);
    assert.equal(special.key, "game20001/v0.0.2/remote/resources/测试 文件.json");
    assert.equal(
        special.url,
        "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/game20001/v0.0.2/remote/resources/%E6%B5%8B%E8%AF%95%20%E6%96%87%E4%BB%B6.json"
    );
});

test("构建产物校验：正常通过，地址、AppID、远程文件缺失时失败", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    await writeArtifact(plan);
    const artifact = await validateArtifact(plan);
    assert.ok(artifact.remoteFiles.length >= 3);
    assert.deepEqual(artifact.settingsFiles, ["settings.test.json"]);
    await writeArtifact(plan, { server: "https://example.com/game20001/v0.0.1" });
    await assert.rejects(validateArtifact(plan), /构建产物的资源地址/);
    await writeArtifact(plan, { appid: "wx_other_test_appid" });
    await assert.rejects(validateArtifact(plan), /AppID/);
    await writeArtifact(plan);
    await fs.rm(path.join(plan.oss.sourceDirPath, "fgui"), { recursive: true, force: true });
    await assert.rejects(validateArtifact(plan), /缺少远程 Bundle 文件：fgui/);
    await fs.rm(plan.oss.sourceDirPath, { recursive: true, force: true });
    await assert.rejects(validateArtifact(plan), /远程资源目录不存在/);
});

test("构建产物校验会确认 build-templates/wechatgame 下普通文件已复制", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    await writeArtifact(plan);
    const templateRoot = path.join(fixture.root, "build-templates", "wechatgame");
    const templateIndex = "const customOpenDataContext = true;\n";
    const templateData = "module.exports = { items: [] };\n";
    await fs.mkdir(path.join(templateRoot, "openDataContext", "render"), { recursive: true });
    await fs.writeFile(path.join(templateRoot, "openDataContext", "index.js"), templateIndex);
    await fs.writeFile(path.join(templateRoot, "openDataContext", "render", "data.js"), templateData);
    await fs.writeFile(path.join(templateRoot, "game.json"), "{}\n");
    await assert.rejects(validateArtifact(plan), /没有应用构建模板文件：openDataContext\/index\.js/);
    await fs.mkdir(path.join(plan.artifactDir, "openDataContext", "render"), { recursive: true });
    await fs.writeFile(path.join(plan.artifactDir, "openDataContext", "index.js"), "const customOpenDataContext = false;\n");
    await fs.writeFile(path.join(plan.artifactDir, "openDataContext", "render", "data.js"), templateData);
    await assert.rejects(validateArtifact(plan), /内容不一致：openDataContext\/index\.js/);
    await fs.writeFile(path.join(plan.artifactDir, "openDataContext", "index.js"), templateIndex);
    await validateArtifact(plan);
});

test("微信上传目录不包含 remote，同时保留原构建产物", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    await writeArtifact(plan);
    const stagingDir = await prepareWechatUploadDir(plan);
    assert.equal(stagingDir, plan.wechat.stagingDir);
    await fs.access(path.join(stagingDir, "project.config.json"));
    await fs.access(path.join(stagingDir, "game.json"));
    await fs.access(path.join(stagingDir, "src", "settings.test.json"));
    await assert.rejects(fs.access(path.join(stagingDir, "remote")));
    await fs.access(path.join(plan.oss.sourceDirPath, "resources", "config.json"));
});

test("环境预检校验 Cocos 版本、可执行文件、微信密钥", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    await assert.rejects(preflightEnvironment(plan, ["build"]), /找不到 Cocos Creator/);
    await fs.mkdir(path.dirname(plan.cocos.executable), { recursive: true });
    await fs.writeFile(plan.cocos.executable, "");
    await preflightEnvironment(plan, ["build"]);
    const packagePath = path.join(fixture.root, "package.json");
    await fs.writeFile(packagePath, JSON.stringify({ name: "pack-test", creator: { version: "3.8.7" } }));
    await assert.rejects(preflightEnvironment(plan, ["build"]), /Cocos 版本校验失败/);
    await assert.rejects(preflightEnvironment(plan, ["wechat"]), /找不到或无法读取微信代码上传密钥/);
    await fs.writeFile(plan.wechat.privateKeyPath, "not a private key");
    await assert.rejects(preflightEnvironment(plan, ["wechat"]), /PEM 私钥/);
    await fs.writeFile(plan.wechat.privateKeyPath, "-----BEGIN PRIVATE KEY-----\ntest\n-----END PRIVATE KEY-----\n");
    await preflightEnvironment(plan, ["wechat"]);
});

test("OSS 上传按大小选择 put 或 multipartUpload，并携带缓存头和 Content-Type", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    const smallPath = path.join(fixture.root, "small.json");
    const largePath = path.join(fixture.root, "large.bin");
    await fs.writeFile(smallPath, Buffer.alloc(64));
    await fs.writeFile(largePath, Buffer.alloc(256));
    const files = [
        { relativePath: "small.json", absolutePath: smallPath, size: 64, key: "game20001/v0.0.2/remote/small.json", url: "https://example.com/small.json" },
        { relativePath: "large.bin", absolutePath: largePath, size: 256, key: "game20001/v0.0.2/remote/large.bin", url: "https://example.com/large.bin" },
    ];
    const calls = [];
    let active = 0;
    let maxActive = 0;
    const client = {
        async put(key, filePath, options) {
            active++;
            maxActive = Math.max(maxActive, active);
            await sleep(15);
            calls.push({ type: "put", key, filePath, options });
            active--;
        },
        async multipartUpload(key, filePath, options) {
            active++;
            maxActive = Math.max(maxActive, active);
            await sleep(15);
            calls.push({ type: "multipartUpload", key, filePath, options });
            active--;
        },
    };
    const progress = [];
    const result = await uploadRemoteFiles({
        plan,
        files,
        client,
        retryDelayMs: 0,
        onProgress: (info) => progress.push(info.completed),
    });
    assert.equal(result.uploadedCount, 2);
    assert.equal(result.totalBytes, 320);
    assert.deepEqual(progress, [1, 2]);
    assert.equal(maxActive, 2);
    const putCall = calls.find((call) => call.type === "put");
    assert.equal(putCall.key, "game20001/v0.0.2/remote/small.json");
    assert.equal(putCall.options.mime, "application/json; charset=utf-8");
    assert.equal(putCall.options.headers["Cache-Control"], "public, max-age=31536000, immutable");
    const multipartCall = calls.find((call) => call.type === "multipartUpload");
    assert.equal(multipartCall.key, "game20001/v0.0.2/remote/large.bin");
    assert.equal(multipartCall.options.partSize, 102400);
    assert.equal(multipartCall.options.parallel, 2);
    assert.equal(multipartCall.options.headers["Cache-Control"], "public, max-age=31536000, immutable");
});

test("OSS 上传失败会重试，最终失败会带出文件名", async (t) => {
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    const file = { relativePath: "a.json", absolutePath: path.join(fixture.root, "a.json"), size: 8, key: "k/a.json", url: "https://example.com/a.json" };
    const retries = [];
    let attempts = 0;
    const flakyClient = {
        async put() {
            attempts++;
            if (attempts < 2) {
                throw new Error("临时错误");
            }
        },
    };
    const result = await uploadRemoteFiles({
        plan,
        files: [file],
        client: flakyClient,
        retryDelayMs: 0,
        maxAttempts: 2,
        onRetry: (info) => retries.push(info.attempt),
    });
    assert.equal(attempts, 2);
    assert.deepEqual(retries, [1]);
    assert.equal(result.uploadedCount, 1);
    const failingClient = {
        async put() {
            throw new Error("拒绝访问");
        },
    };
    await assert.rejects(
        uploadRemoteFiles({ plan, files: [file], client: failingClient, retryDelayMs: 0, maxAttempts: 1 }),
        /OSS 上传失败（a\.json）：拒绝访问/
    );
});

test("OSS 公网校验支持全量/抽样，并识别 403 和长度不一致", async () => {
    const files = [
        { relativePath: "a.json", size: 10, url: "https://example.com/a.json" },
        { relativePath: "b.json", size: 20, url: "https://example.com/b.json" },
    ];
    const requested = [];
    const fetchImpl = async (url, options) => {
        requested.push({ url, method: options.method });
        return new Response(null, { status: 200, headers: { "content-length": String(files.find((file) => file.url === url).size) } });
    };
    const allResult = await verifyRemoteFiles({ files, fetchImpl, retryDelayMs: 0, maxAttempts: 1 });
    assert.equal(allResult.verifiedCount, 2);
    assert.deepEqual(requested.map((item) => item.method), ["HEAD", "HEAD"]);
    requested.length = 0;
    const sampleResult = await verifyRemoteFiles({ files, allObjects: false, fetchImpl, retryDelayMs: 0, maxAttempts: 1 });
    assert.equal(sampleResult.verifiedCount, 1);
    assert.equal(requested.length, 1);
    const forbiddenFetch = async () => new Response(null, { status: 403 });
    await assert.rejects(
        verifyRemoteFiles({ files, fetchImpl: forbiddenFetch, retryDelayMs: 0, maxAttempts: 1 }),
        /远程资源校验失败（https:\/\/example\.com\/a\.json）：HTTP 403/
    );
    const wrongLengthFetch = async () => new Response(null, { status: 200, headers: { "content-length": "999" } });
    await assert.rejects(
        verifyRemoteFiles({ files, fetchImpl: wrongLengthFetch, retryDelayMs: 0, maxAttempts: 1 }),
        /Content-Length 不一致/
    );
});

test("命令行参数、CI 参数和开发者工具参数符合预期", async (t) => {
    assert.deepEqual(parseArguments([]), {
        command: "all",
        configPath: DEFAULT_CONFIG_PATH,
        versionOverride: null,
        dryRun: false,
        help: false,
    });
    const parsed = parseArguments(["build", "--version", "1.2.3", "--dry-run", "--config", "custom.jsonc"]);
    assert.equal(parsed.command, "build");
    assert.equal(parsed.versionOverride, "1.2.3");
    assert.equal(parsed.dryRun, true);
    assert.equal(parsed.configPath, path.resolve("custom.jsonc"));
    assert.equal(parseArguments(["--version=0.0.9"]).versionOverride, "0.0.9");
    assert.throws(() => parseArguments(["deploy"]), /未知子命令/);
    assert.throws(() => parseArguments(["--bogus"]), /未知选项/);
    assert.throws(() => parseArguments(["--version"]), /需要提供/);
    const fixture = await createFixture(t);
    const plan = await loadPlan(fixture);
    const stagingDir = "C:\\tmp\\wechat-upload";
    const ciRequest = buildCiRequest(plan, stagingDir);
    assert.deepEqual(ciRequest.projectOptions, {
        appid: plan.appid,
        type: "miniGame",
        projectPath: stagingDir,
        privateKeyPath: plan.wechat.privateKeyPath,
        ignores: ["remote/**/*"],
    });
    assert.equal(ciRequest.uploadOptions.setting, undefined);
    assert.equal(Object.hasOwn(ciRequest.uploadOptions, "setting"), false);
    assert.equal(ciRequest.uploadOptions.version, "0.0.2");
    assert.equal(ciRequest.uploadOptions.desc, "tankWar 0.0.2 自动构建");
    assert.equal(ciRequest.uploadOptions.robot, 2);
    assert.equal(ciRequest.uploadOptions.threads, 2);
    const planWithSettings = { ...plan, wechat: { ...plan.wechat, compileSettings: { es6: true } } };
    assert.deepEqual(buildCiRequest(planWithSettings, stagingDir).uploadOptions.setting, { es6: true });
    assert.deepEqual(buildDevtoolsArgs(plan, stagingDir), [
        "--lang",
        "zh",
        "upload",
        "--project",
        stagingDir,
        "--version",
        "0.0.2",
        "--desc",
        "tankWar 0.0.2 自动构建",
    ]);
    const planWithPort = { ...plan, wechat: { ...plan.wechat, devtools: { ...plan.wechat.devtools, port: 9420 } } };
    assert.deepEqual(buildDevtoolsArgs(planWithPort, stagingDir).slice(0, 5), ["--lang", "zh", "--port", "9420", "upload"]);
});

test("并发任务池限制并发数并在失败后停止调度", async () => {
    let active = 0;
    let maxActive = 0;
    await runPool([1, 2, 3, 4, 5], 2, async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await sleep(10);
        active--;
    });
    assert.equal(maxActive, 2);
    let started = 0;
    await assert.rejects(
        runPool([1, 2, 3, 4, 5], 1, async (value) => {
            started++;
            if (value === 2) {
                throw new Error("并发测试失败");
            }
        }),
        /并发测试失败/
    );
    assert.equal(started, 2);
});
