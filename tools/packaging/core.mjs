/**
 * @file core.mjs
 * @description 客户端打包自动化的公共能力：配置与模板解析、版本地址计算、产物校验、微信上传目录准备和通用异步工具。
 * @category 打包自动化
 */

import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * @constant {string} PACKAGE_DIR - 当前脚本所在目录。
 * @private
 */
const PACKAGE_DIR = path.dirname(fileURLToPath(import.meta.url));

/**
 * @constant {string} PROJECT_ROOT - 仓库根目录。
 */
export const PROJECT_ROOT = path.resolve(PACKAGE_DIR, "..", "..");

/**
 * @constant {string} DEFAULT_CONFIG_PATH - 默认的本地打包配置文件路径。
 */
export const DEFAULT_CONFIG_PATH = path.join(PROJECT_ROOT, "tools", "packaging", "packaging.config.jsonc");

/**
 * @constant {string} GENERATED_CONFIG_RELATIVE_PATH - 传给 Cocos Creator 的运行配置相对路径。
 */
export const GENERATED_CONFIG_RELATIVE_PATH = path.join("build", "automation", "wechatgame.build.json");

/**
 * @constant {string[]} SUPPORTED_UPLOADERS - 支持的微信上传方式。
 */
export const SUPPORTED_UPLOADERS = Object.freeze(["miniprogram-ci", "devtools-cli"]);

/**
 * @constant {RegExp} SEMVER_PATTERN - 本自动化使用的语义化版本格式，不包含前缀 v。
 * @private
 */
const SEMVER_PATTERN = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/**
 * @constant {Record<string, string>} CONTENT_TYPE_MAP - 常见远程资源扩展名对应的 Content-Type。
 * @private
 */
const CONTENT_TYPE_MAP = Object.freeze({
    ".json": "application/json; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".atlas": "text/plain; charset=utf-8",
    ".plist": "application/xml; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp4": "video/mp4",
    ".wasm": "application/wasm",
    ".bin": "application/octet-stream",
    ".zip": "application/zip",
});

/**
 * @description 移除 JSONC 文本中的行注释和块注释，同时保留字符串中的斜杠。
 * @param {string} text - JSONC 原文。
 * @returns {string} 可交给 JSON.parse 的 JSON 文本。
 */
export function stripJsonComments(text) {
    let result = "";
    let inString = false;
    let escaped = false;
    for (let index = 0; index < text.length; index++) {
        const char = text[index];
        const next = text[index + 1];
        if (inString) {
            result += char;
            if (escaped) {
                escaped = false;
            } else if (char === "\\") {
                escaped = true;
            } else if (char === '"') {
                inString = false;
            }
            continue;
        }
        if (char === '"') {
            inString = true;
            result += char;
            continue;
        }
        if (char === "/" && next === "/") {
            while (index < text.length && text[index] !== "\n") {
                index++;
            }
            result += "\n";
            continue;
        }
        if (char === "/" && next === "*") {
            index += 2;
            while (index < text.length && !(text[index] === "*" && text[index + 1] === "/")) {
                index++;
            }
            index++;
            continue;
        }
        result += char;
    }
    return result;
}

/**
 * @description 从 JSON 解析错误中提取行列信息，避免把可能包含密钥的原文片段带进日志。
 * @param {unknown} error - 捕获到的异常。
 * @returns {string} 中文位置描述。
 * @private
 */
function describeParseError(error) {
    const message = error instanceof Error ? error.message : "";
    const matched = message.match(/line (\d+) column (\d+)/);
    return matched ? `（第 ${matched[1]} 行，第 ${matched[2]} 列）` : "";
}

/**
 * @description 解析 JSONC 文本。
 * @param {string} text - JSONC 原文。
 * @param {string} label - 用于错误提示的名称。
 * @returns {any} 解析结果。
 */
export function parseJsonc(text, label = "配置") {
    try {
        return JSON.parse(stripJsonComments(text.replace(/^\uFEFF/, "")));
    } catch (error) {
        throw new Error(`${label} 解析失败${describeParseError(error)}，请检查 JSONC 注释和逗号`);
    }
}

/**
 * @description 解析普通 JSON 文本。
 * @param {string} text - JSON 原文。
 * @param {string} label - 用于错误提示的名称。
 * @returns {any} 解析结果。
 */
export function parseJson(text, label = "JSON") {
    try {
        return JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch (error) {
        throw new Error(`${label} 解析失败${describeParseError(error)}，请检查 JSON 语法`);
    }
}

/**
 * @description 读取 UTF-8 文本文件，并把底层系统错误转成中文提示。
 * @param {string} filePath - 文件绝对路径。
 * @param {string} label - 用于错误提示的名称。
 * @returns {Promise<string>} 文件文本。
 * @private
 */
async function readUtf8File(filePath, label) {
    try {
        return await fs.readFile(filePath, "utf8");
    } catch (error) {
        const code = error && typeof error === "object" ? error.code : "";
        throw new Error(`${label}${code === "ENOENT" ? "不存在" : "读取失败"}：${filePath}`);
    }
}

/**
 * @description 读取 JSON 文件。
 * @param {string} filePath - 文件绝对路径。
 * @param {string} label - 用于错误提示的名称。
 * @returns {Promise<any>} 解析结果。
 */
export async function readJsonFile(filePath, label) {
    return parseJson(await readUtf8File(filePath, label), label);
}

/**
 * @description 读取 JSONC 文件。
 * @param {string} filePath - 文件绝对路径。
 * @param {string} label - 用于错误提示的名称。
 * @returns {Promise<any>} 解析结果。
 */
export async function readJsoncFile(filePath, label) {
    return parseJsonc(await readUtf8File(filePath, label), label);
}

/**
 * @description 校验值是非空普通对象。
 * @param {unknown} value - 待校验值。
 * @param {string} label - 字段名。
 * @returns {Record<string, any>} 校验通过的对象。
 * @private
 */
function assertObject(value, label) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error(`${label} 必须是对象`);
    }
    return value;
}

/**
 * @description 校验值是非空字符串并返回去除首尾空白后的结果。
 * @param {unknown} value - 待校验值。
 * @param {string} label - 字段名。
 * @returns {string} 校验后的字符串。
 * @private
 */
function assertNonEmptyString(value, label) {
    if (typeof value !== "string" || value.trim() === "") {
        throw new Error(`${label} 必须是非空字符串`);
    }
    return value.trim();
}

/**
 * @description 校验正整数。
 * @param {unknown} value - 待校验值。
 * @param {string} label - 字段名。
 * @returns {number} 校验后的整数。
 * @private
 */
function assertPositiveInteger(value, label) {
    if (!Number.isInteger(value) || value <= 0) {
        throw new Error(`${label} 必须是正整数`);
    }
    return value;
}

/**
 * @description 校验语义化版本号（不带 v 前缀）。
 * @param {unknown} version - 版本号。
 * @returns {string} 校验后的版本号。
 */
export function validateVersion(version) {
    if (typeof version !== "string" || !SEMVER_PATTERN.test(version)) {
        throw new Error("版本号必须是形如 0.0.2 的语义化版本，不带 v 前缀");
    }
    return version;
}

/**
 * @description 替换字符串中的 {{version}} 占位符。
 * @param {string} text - 原始文本。
 * @param {string} version - 版本号。
 * @returns {string} 替换结果。
 */
export function replaceVersionTokens(text, version) {
    if (typeof text !== "string") {
        throw new Error("包含版本占位符的配置必须是字符串");
    }
    return text.replaceAll("{{version}}", version);
}

/**
 * @description 判断候选路径是否严格位于父目录内。
 * @param {string} candidate - 候选路径。
 * @param {string} parent - 父目录。
 * @returns {boolean} 是否位于父目录内。
 */
export function isPathInside(candidate, parent) {
    const relative = path.relative(path.resolve(parent), path.resolve(candidate));
    return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

/**
 * @description 把配置里的相对路径解析为仓库根目录下的绝对路径。
 * @param {string} projectRoot - 仓库根目录。
 * @param {string} targetPath - 配置路径。
 * @returns {string} 绝对路径。
 */
export function resolveProjectPath(projectRoot, targetPath) {
    return path.isAbsolute(targetPath) ? path.resolve(targetPath) : path.resolve(projectRoot, targetPath);
}

/**
 * @description 校验并规范化 OSS 访问根地址。
 * @param {string} rawUrl - 配置的访问根地址。
 * @param {boolean} secure - 是否强制 HTTPS。
 * @returns {string} 去掉末尾斜杠的根地址。
 */
export function normalizePublicBaseUrl(rawUrl, secure) {
    let url;
    try {
        url = new URL(assertNonEmptyString(rawUrl, "oss.publicBaseUrl"));
    } catch (error) {
        if (error instanceof Error && error.message.includes("oss.publicBaseUrl")) {
            throw error;
        }
        throw new Error("oss.publicBaseUrl 不是合法的 URL");
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
        throw new Error("oss.publicBaseUrl 只支持 http 或 https");
    }
    if (secure && url.protocol !== "https:") {
        throw new Error("oss.secure 为 true 时，oss.publicBaseUrl 必须使用 https");
    }
    if (url.username || url.password) {
        throw new Error("oss.publicBaseUrl 不能包含用户名或密码");
    }
    if (url.search || url.hash) {
        throw new Error("oss.publicBaseUrl 不能包含查询参数或哈希");
    }
    return url.href.replace(/\/+$/, "");
}

/**
 * @description 校验并规范化 OSS Object 前缀，返回不带首尾斜杠的 POSIX 路径。
 * @param {string} rawPrefix - 已替换版本占位符的前缀。
 * @returns {string} 规范化后的前缀。
 */
export function normalizeOssPrefix(rawPrefix) {
    const prefix = assertNonEmptyString(rawPrefix, "oss.objectPrefix").replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
    if (!prefix) {
        throw new Error("oss.objectPrefix 不能为空");
    }
    const segments = prefix.split("/");
    if (segments.some((segment) => segment === "" || segment === "." || segment === "..")) {
        throw new Error("oss.objectPrefix 不能包含连续斜杠、. 或 .. 路径段");
    }
    return prefix;
}

/**
 * @description 根据构建模板的 buildPath 和 outputName 计算构建产物目录。
 * @param {string} projectRoot - 仓库根目录。
 * @param {string} buildPath - 模板中的 buildPath。
 * @param {string} outputName - 模板中的 outputName。
 * @returns {string} 产物目录绝对路径。
 * @private
 */
function resolveArtifactDir(projectRoot, buildPath, outputName) {
    const normalizedBuildPath = assertNonEmptyString(buildPath, "Cocos 构建模板 buildPath");
    const normalizedOutputName = assertNonEmptyString(outputName, "Cocos 构建模板 outputName");
    let baseDir;
    if (normalizedBuildPath.startsWith("project://")) {
        const relativePath = normalizedBuildPath.slice("project://".length);
        if (relativePath === "") {
            throw new Error("Cocos 构建模板 buildPath 不能只是 project://");
        }
        baseDir = path.resolve(projectRoot, relativePath);
    } else if (path.isAbsolute(normalizedBuildPath)) {
        baseDir = path.resolve(normalizedBuildPath);
    } else {
        baseDir = path.resolve(projectRoot, normalizedBuildPath);
    }
    const artifactDir = path.resolve(baseDir, normalizedOutputName);
    if (!isPathInside(artifactDir, projectRoot)) {
        throw new Error("Cocos 构建产物目录必须位于仓库根目录内，请检查模板的 buildPath 和 outputName");
    }
    return artifactDir;
}

/**
 * @description 读取并校验打包配置、Cocos 构建模板，生成一次打包所需的计划对象。
 * @param {object} options - 加载选项。
 * @param {string} [options.configPath] - 打包配置路径。
 * @param {string | null} [options.versionOverride] - 命令行指定的版本号，优先于配置文件。
 * @param {string} [options.projectRoot] - 仓库根目录，测试时使用。
 * @returns {Promise<Record<string, any>>} 打包计划。
 */
export async function createPackPlan({ configPath = DEFAULT_CONFIG_PATH, versionOverride = null, projectRoot = PROJECT_ROOT } = {}) {
    const normalizedProjectRoot = path.resolve(projectRoot);
    const resolvedConfigPath = path.resolve(configPath);
    const config = assertObject(await readJsoncFile(resolvedConfigPath, "打包配置"), "打包配置");
    if (config.schemaVersion !== 1) {
        throw new Error("打包配置 schemaVersion 必须为 1");
    }
    const release = assertObject(config.release, "release");
    const configVersion = validateVersion(release.version);
    const version = versionOverride === null || versionOverride === undefined ? configVersion : validateVersion(versionOverride);
    if (release.description !== undefined && typeof release.description !== "string") {
        throw new Error("release.description 必须是字符串");
    }
    const description = replaceVersionTokens(release.description ?? "", version).trim();

    const cocos = assertObject(config.cocos, "cocos");
    const cocosExecutable = resolveProjectPath(normalizedProjectRoot, assertNonEmptyString(cocos.executable, "cocos.executable"));
    const cocosVersion = assertNonEmptyString(cocos.version, "cocos.version");
    const templatePath = resolveProjectPath(normalizedProjectRoot, assertNonEmptyString(cocos.buildConfigTemplate, "cocos.buildConfigTemplate"));
    if (!Array.isArray(cocos.expectedRemoteBundles) || cocos.expectedRemoteBundles.length === 0) {
        throw new Error("cocos.expectedRemoteBundles 必须是非空数组");
    }
    const expectedRemoteBundles = cocos.expectedRemoteBundles.map((bundle, index) =>
        assertNonEmptyString(bundle, `cocos.expectedRemoteBundles[${index}]`)
    );

    const template = assertObject(await readJsonFile(templatePath, "Cocos 构建模板"), "Cocos 构建模板");
    if (template.platform !== "wechatgame") {
        throw new Error("Cocos 构建模板的 platform 必须为 wechatgame");
    }
    const misplacedOpenDataContext = path.join(normalizedProjectRoot, "build-templates", "openDataContext");
    let hasMisplacedOpenDataContext = true;
    try {
        await fs.access(misplacedOpenDataContext);
    } catch (error) {
        hasMisplacedOpenDataContext = false;
    }
    if (hasMisplacedOpenDataContext) {
        throw new Error("build-templates/openDataContext 不会被 Cocos 自动应用，请移动到 build-templates/wechatgame/openDataContext");
    }
    const appid = assertNonEmptyString(template.packages?.wechatgame?.appid, "Cocos 构建模板 packages.wechatgame.appid");
    const artifactDir = resolveArtifactDir(normalizedProjectRoot, template.buildPath, template.outputName);
    const generatedConfigPath = path.join(normalizedProjectRoot, GENERATED_CONFIG_RELATIVE_PATH);
    const stagingDir = path.join(path.dirname(generatedConfigPath), "wechat-upload");
    if (isPathInside(generatedConfigPath, artifactDir) || isPathInside(stagingDir, artifactDir)) {
        throw new Error("运行配置或微信上传临时目录不能位于构建产物目录内，请调整模板的 buildPath 和 outputName");
    }

    const oss = assertObject(config.oss, "oss");
    if (typeof oss.secure !== "boolean") {
        throw new Error("oss.secure 必须是布尔值");
    }
    const publicBaseUrl = normalizePublicBaseUrl(oss.publicBaseUrl, oss.secure);
    const rawPrefix = assertNonEmptyString(oss.objectPrefix, "oss.objectPrefix");
    if (!rawPrefix.includes("{{version}}")) {
        throw new Error("oss.objectPrefix 必须包含 {{version}}，用于隔离每次发布的 OSS 目录");
    }
    const ossPrefix = normalizeOssPrefix(replaceVersionTokens(rawPrefix, version));
    const remoteUrl = `${publicBaseUrl}/${ossPrefix}`;
    const sourceDir = assertNonEmptyString(oss.sourceDir, "oss.sourceDir");
    if (path.isAbsolute(sourceDir)) {
        throw new Error("oss.sourceDir 必须是构建产物目录内的相对路径");
    }
    const sourceDirPath = path.resolve(artifactDir, sourceDir);
    if (!isPathInside(sourceDirPath, artifactDir)) {
        throw new Error("oss.sourceDir 必须是构建产物目录内的相对子目录");
    }
    const sourceDirPosix = path.relative(artifactDir, sourceDirPath).split(path.sep).join("/");
    if (sourceDirPosix !== "remote") {
        throw new Error("Cocos 微信小游戏的远程资源目录固定为 remote，oss.sourceDir 只能指向 remote");
    }
    const uploadPrefix = `${ossPrefix}/${sourceDirPosix}`;
    const credentials = assertObject(oss.credentials, "oss.credentials");
    const accessKeyId = assertNonEmptyString(credentials.accessKeyId, "oss.credentials.accessKeyId");
    const accessKeySecret = assertNonEmptyString(credentials.accessKeySecret, "oss.credentials.accessKeySecret");
    const securityToken = typeof credentials.securityToken === "string" ? credentials.securityToken.trim() : "";
    const upload = assertObject(oss.upload ?? {}, "oss.upload");
    const uploadOptions = {
        cacheControl: assertNonEmptyString(upload.cacheControl ?? "public, max-age=31536000, immutable", "oss.upload.cacheControl"),
        concurrency: upload.concurrency === undefined ? 4 : assertPositiveInteger(upload.concurrency, "oss.upload.concurrency"),
        multipartThresholdBytes:
            upload.multipartThresholdBytes === undefined
                ? 10 * 1024 * 1024
                : assertPositiveInteger(upload.multipartThresholdBytes, "oss.upload.multipartThresholdBytes"),
        partSizeBytes:
            upload.partSizeBytes === undefined ? 4 * 1024 * 1024 : assertPositiveInteger(upload.partSizeBytes, "oss.upload.partSizeBytes"),
    };
    if (uploadOptions.partSizeBytes < 100 * 1024) {
        throw new Error("oss.upload.partSizeBytes 不能小于 102400（100 KiB）");
    }
    const verify = assertObject(oss.verify ?? {}, "oss.verify");
    if (verify.allObjects !== undefined && typeof verify.allObjects !== "boolean") {
        throw new Error("oss.verify.allObjects 必须是布尔值");
    }
    const verifyOptions = {
        allObjects: verify.allObjects ?? true,
        concurrency: verify.concurrency === undefined ? 8 : assertPositiveInteger(verify.concurrency, "oss.verify.concurrency"),
    };

    const wechat = assertObject(config.wechat, "wechat");
    const uploader = assertNonEmptyString(wechat.uploader, "wechat.uploader");
    if (!SUPPORTED_UPLOADERS.includes(uploader)) {
        throw new Error(`wechat.uploader 只支持 ${SUPPORTED_UPLOADERS.join(" 或 ")}`);
    }
    const projectType = assertNonEmptyString(wechat.projectType ?? "miniGame", "wechat.projectType");
    if (projectType !== "miniGame") {
        throw new Error("wechat.projectType 当前只支持 miniGame（微信小游戏）");
    }
    const robot = wechat.robot === undefined ? 1 : wechat.robot;
    if (!Number.isInteger(robot) || robot < 1 || robot > 30) {
        throw new Error("wechat.robot 必须是 1 到 30 的整数");
    }
    const threads = wechat.threads === undefined ? 4 : assertPositiveInteger(wechat.threads, "wechat.threads");
    if (wechat.compileSettings !== undefined && wechat.compileSettings !== null) {
        assertObject(wechat.compileSettings, "wechat.compileSettings");
    }
    const compileSettings = wechat.compileSettings ?? null;
    let privateKeyPath = null;
    if (uploader === "miniprogram-ci") {
        privateKeyPath = resolveProjectPath(normalizedProjectRoot, assertNonEmptyString(wechat.privateKeyPath, "wechat.privateKeyPath"));
    }
    let devtoolsExecutable = null;
    let devtoolsPort = null;
    if (wechat.devtoolsCli !== undefined) {
        const devtools = assertObject(wechat.devtoolsCli, "wechat.devtoolsCli");
        devtoolsExecutable = resolveProjectPath(normalizedProjectRoot, assertNonEmptyString(devtools.executable, "wechat.devtoolsCli.executable"));
        if (devtools.port !== undefined && devtools.port !== null) {
            if (!Number.isInteger(devtools.port) || devtools.port < 1 || devtools.port > 65535) {
                throw new Error("wechat.devtoolsCli.port 必须是 1 到 65535 的整数或 null");
            }
            devtoolsPort = devtools.port;
        }
    }
    if (uploader === "devtools-cli" && !devtoolsExecutable) {
        throw new Error("wechat.uploader 为 devtools-cli 时必须配置 wechat.devtoolsCli.executable");
    }

    const generatedConfig = structuredClone(template);
    generatedConfig.server = remoteUrl;

    return {
        configPath: resolvedConfigPath,
        projectRoot: normalizedProjectRoot,
        config,
        version,
        description,
        templatePath,
        template,
        generatedConfig,
        generatedConfigPath,
        artifactDir,
        appid,
        expectedRemoteBundles: [...new Set(expectedRemoteBundles)],
        cocos: { executable: cocosExecutable, version: cocosVersion },
        oss: {
            region: assertNonEmptyString(oss.region, "oss.region"),
            bucket: assertNonEmptyString(oss.bucket, "oss.bucket"),
            secure: oss.secure,
            publicBaseUrl,
            prefix: ossPrefix,
            uploadPrefix,
            sourceDir,
            sourceDirPath,
            sourceDirPosix,
            remoteUrl,
            credentials: { accessKeyId, accessKeySecret, securityToken },
            upload: uploadOptions,
            verify: verifyOptions,
        },
        wechat: {
            uploader,
            projectType,
            privateKeyPath,
            stagingDir,
            robot,
            threads,
            compileSettings,
            devtools: { executable: devtoolsExecutable, port: devtoolsPort },
        },
    };
}

/**
 * @description 根据扩展名猜测远程资源 Content-Type。
 * @param {string} filePath - 文件路径。
 * @returns {string} Content-Type。
 */
export function guessContentType(filePath) {
    return CONTENT_TYPE_MAP[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

/**
 * @description 列出远程资源目录下的全部文件，并计算上传 Key 与公网 URL。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<Array<{absolutePath: string, relativePath: string, size: number, key: string, url: string}>>} 文件清单。
 */
export async function listRemoteFiles(plan) {
    const files = [];
    const rootDir = plan.oss.sourceDirPath;

    /**
     * @description 递归遍历目录。
     * @param {string} currentDir - 当前绝对目录。
     * @param {string} relativeDir - 相对远程资源根目录的 POSIX 路径。
     * @returns {Promise<void>}
     * @private
     */
    async function walk(currentDir, relativeDir) {
        let entries;
        try {
            entries = await fs.readdir(currentDir, { withFileTypes: true });
        } catch (error) {
            const code = error && typeof error === "object" ? error.code : "";
            throw new Error(`远程资源目录${code === "ENOENT" ? "不存在" : "读取失败"}：${currentDir}`);
        }
        entries.sort((left, right) => left.name.localeCompare(right.name));
        for (const entry of entries) {
            const absolutePath = path.join(currentDir, entry.name);
            const relativePath = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
            if (entry.isSymbolicLink()) {
                throw new Error(`远程资源目录不允许符号链接：${absolutePath}`);
            }
            if (entry.isDirectory()) {
                await walk(absolutePath, relativePath);
                continue;
            }
            if (!entry.isFile()) {
                throw new Error(`远程资源目录包含不支持的文件类型：${absolutePath}`);
            }
            const info = await fs.stat(absolutePath);
            const key = `${plan.oss.uploadPrefix}/${relativePath}`;
            const encodedKey = key.split("/").map((segment) => encodeURIComponent(segment)).join("/");
            files.push({
                absolutePath,
                relativePath,
                size: info.size,
                key,
                url: `${plan.oss.publicBaseUrl}/${encodedKey}`,
            });
        }
    }

    await walk(rootDir, "");
    return files;
}

/**
 * @description 校验 build-templates/<platform>/ 下的普通文件是否已被 Cocos 自动复制到构建产物。
 * JSON 和 EJS 文件由构建流程解析或融合，不参与逐字节比较。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<number>} 已核对的文件数量。
 * @private
 */
async function validateCopiedPlatformTemplates(plan) {
    const templateRoot = path.join(plan.projectRoot, "build-templates", plan.template.platform);
    try {
        await fs.access(templateRoot);
    } catch (error) {
        return 0;
    }
    let checkedCount = 0;

    /**
     * @description 递归核对模板目录中的普通文件。
     * @param {string} currentDir - 当前模板目录。
     * @param {string} relativeDir - 相对平台模板根目录的 POSIX 路径。
     * @returns {Promise<void>}
     * @private
     */
    async function walk(currentDir, relativeDir) {
        const entries = await fs.readdir(currentDir, { withFileTypes: true });
        entries.sort((left, right) => left.name.localeCompare(right.name));
        for (const entry of entries) {
            const relativePath = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
            const sourcePath = path.join(currentDir, entry.name);
            if (entry.isSymbolicLink()) {
                throw new Error(`构建模板目录不允许符号链接：${sourcePath}`);
            }
            if (entry.isDirectory()) {
                await walk(sourcePath, relativePath);
                continue;
            }
            if (!entry.isFile()) {
                throw new Error(`构建模板目录包含不支持的文件类型：${sourcePath}`);
            }
            const extension = path.extname(entry.name).toLowerCase();
            if (extension === ".json" || extension === ".ejs") {
                continue;
            }
            const targetPath = path.join(plan.artifactDir, ...relativePath.split("/"));
            let targetContent;
            try {
                targetContent = await fs.readFile(targetPath);
            } catch (error) {
                throw new Error(`构建产物没有应用构建模板文件：${relativePath}，请确认文件位于 build-templates/${plan.template.platform}/ 下`);
            }
            const sourceContent = await fs.readFile(sourcePath);
            if (!sourceContent.equals(targetContent)) {
                throw new Error(`构建产物中的构建模板文件内容不一致：${relativePath}`);
            }
            checkedCount++;
        }
    }

    await walk(templateRoot, "");
    return checkedCount;
}

/**
 * @description 校验 Cocos 构建产物是否完整、版本地址是否一致，并返回远程文件清单。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<{artifactDir: string, remoteFiles: Array<Record<string, any>>, settingsFiles: string[]}>} 产物信息。
 */
export async function validateArtifact(plan) {
    const projectConfig = await readJsonFile(path.join(plan.artifactDir, "project.config.json"), "微信项目配置 project.config.json");
    if (projectConfig.appid !== plan.appid) {
        throw new Error(`构建产物 AppID（${projectConfig.appid ?? "空"}）与构建模板（${plan.appid}）不一致`);
    }
    assertObject(await readJsonFile(path.join(plan.artifactDir, "game.json"), "微信游戏配置 game.json"), "game.json");
    const srcDir = path.join(plan.artifactDir, "src");
    let entries;
    try {
        entries = await fs.readdir(srcDir);
    } catch (error) {
        throw new Error(`构建产物缺少 src 目录：${srcDir}`);
    }
    const settingsFiles = entries.filter((name) => /^settings.*\.json$/.test(name)).sort();
    if (settingsFiles.length === 0) {
        throw new Error("构建产物 src 目录中没有 settings*.json");
    }
    const normalizeServer = (value) => String(value ?? "").replace(/\/+$/, "");
    const remoteBundles = new Set();
    for (const name of settingsFiles) {
        const settings = assertObject(await readJsonFile(path.join(srcDir, name), `构建配置 ${name}`), name);
        if (normalizeServer(settings.assets?.server) !== normalizeServer(plan.oss.remoteUrl)) {
            throw new Error(`构建产物的资源地址（${settings.assets?.server ?? "空"}）与本次版本地址（${plan.oss.remoteUrl}）不一致`);
        }
        for (const bundle of settings.assets?.remoteBundles ?? []) {
            remoteBundles.add(bundle);
        }
    }
    for (const bundle of plan.expectedRemoteBundles) {
        if (!remoteBundles.has(bundle)) {
            throw new Error(`构建产物未将 ${bundle} 标记为远程 Bundle，请检查 Cocos 的 Bundle 配置`);
        }
    }
    const remoteFiles = await listRemoteFiles(plan);
    if (remoteFiles.length === 0) {
        throw new Error(`远程资源目录为空：${plan.oss.sourceDirPath}`);
    }
    for (const bundle of plan.expectedRemoteBundles) {
        if (!remoteFiles.some((file) => file.relativePath.startsWith(`${bundle}/`))) {
            throw new Error(`remote 目录中缺少远程 Bundle 文件：${bundle}`);
        }
    }
    await validateCopiedPlatformTemplates(plan);
    return { artifactDir: plan.artifactDir, remoteFiles, settingsFiles };
}

/**
 * @description 生成供微信上传使用的临时目录，复制构建产物但排除远程资源目录。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<string>} 微信上传临时目录。
 */
export async function prepareWechatUploadDir(plan) {
    const stagingDir = plan.wechat.stagingDir;
    const excludedRelative = path.relative(plan.artifactDir, plan.oss.sourceDirPath);
    await fs.rm(stagingDir, { recursive: true, force: true });
    await fs.mkdir(path.dirname(stagingDir), { recursive: true });
    await fs.cp(plan.artifactDir, stagingDir, {
        recursive: true,
        filter: (sourcePath) => {
            const relative = path.relative(plan.artifactDir, sourcePath);
            if (relative === "") {
                return true;
            }
            return relative !== excludedRelative && !relative.startsWith(`${excludedRelative}${path.sep}`);
        },
    });
    await fs.access(path.join(stagingDir, "project.config.json"));
    let remoteStillExists = true;
    try {
        await fs.access(path.join(stagingDir, excludedRelative));
    } catch (error) {
        remoteStillExists = false;
    }
    if (remoteStillExists) {
        throw new Error("微信上传目录准备失败：远程资源目录未被排除");
    }
    return stagingDir;
}

/**
 * @description 执行阶段前的环境校验，不访问网络、不修改文件。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {string[]} stages - 要执行的阶段。
 * @returns {Promise<void>}
 */
export async function preflightEnvironment(plan, stages) {
    const stageSet = new Set(stages);
    if (stageSet.has("build")) {
        try {
            await fs.access(plan.cocos.executable);
        } catch (error) {
            throw new Error(`找不到 Cocos Creator 可执行文件：${plan.cocos.executable}`);
        }
        const packageJson = await readJsonFile(path.join(plan.projectRoot, "package.json"), "package.json");
        if (packageJson.creator?.version !== plan.cocos.version) {
            throw new Error(`Cocos 版本校验失败：配置 ${plan.cocos.version}，package.json 为 ${packageJson.creator?.version ?? "空"}`);
        }
    }
    if (stageSet.has("wechat")) {
        if (plan.wechat.uploader === "miniprogram-ci") {
            try {
                await fs.access(plan.wechat.privateKeyPath);
                const keyText = await fs.readFile(plan.wechat.privateKeyPath, "utf8");
                if (!/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(keyText)) {
                    throw new Error("格式不正确");
                }
            } catch (error) {
                const reason = error instanceof Error ? error.message : String(error);
                if (reason === "格式不正确") {
                    throw new Error("微信代码上传密钥不是有效的 PEM 私钥文件，请检查 wechat.privateKeyPath");
                }
                throw new Error(`找不到或无法读取微信代码上传密钥：${plan.wechat.privateKeyPath}`);
            }
        } else {
            try {
                await fs.access(plan.wechat.devtools.executable);
            } catch (error) {
                throw new Error(`找不到微信开发者工具 CLI：${plan.wechat.devtools.executable}`);
            }
        }
    }
}

/**
 * @description 以有限并发执行异步任务；任一任务失败后不再调度新任务，并等待已开始的任务结束。
 * @template T
 * @param {Iterable<T>} items - 待处理项。
 * @param {number} limit - 最大并发数。
 * @param {(item: T, index: number) => Promise<void>} worker - 单项处理函数。
 * @returns {Promise<void>}
 */
export async function runPool(items, limit, worker) {
    const list = Array.from(items);
    if (list.length === 0) {
        return;
    }
    if (!Number.isInteger(limit) || limit < 1) {
        throw new Error("并发数必须是正整数");
    }
    const workerCount = Math.min(limit, list.length);
    let nextIndex = 0;
    let firstError = null;
    const runners = Array.from({ length: workerCount }, async () => {
        while (firstError === null) {
            const index = nextIndex;
            nextIndex++;
            if (index >= list.length) {
                return;
            }
            try {
                await worker(list[index], index);
            } catch (error) {
                if (firstError === null) {
                    firstError = error;
                }
                return;
            }
        }
    });
    await Promise.all(runners);
    if (firstError !== null) {
        throw firstError;
    }
}

/**
 * @description 等待指定毫秒数。
 * @param {number} milliseconds - 等待时间。
 * @returns {Promise<void>}
 */
export function sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * @description 失败后按线性退避重试异步操作。
 * @template T
 * @param {() => Promise<T>} operation - 待执行操作。
 * @param {object} [options] - 重试选项。
 * @param {number} [options.maxAttempts] - 最大尝试次数。
 * @param {number} [options.delayMs] - 首次重试等待毫秒数，后续按次数线性增加。
 * @param {(attempt: number, error: unknown) => void} [options.onRetry] - 重试回调。
 * @returns {Promise<T>} 操作结果。
 */
export async function withRetries(operation, { maxAttempts = 3, delayMs = 500, onRetry = null } = {}) {
    let lastError;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await operation();
        } catch (error) {
            lastError = error;
            if (attempt >= maxAttempts) {
                break;
            }
            onRetry?.(attempt, error);
            await sleep(delayMs * attempt);
        }
    }
    throw lastError;
}

/**
 * @description 启动外部进程并等待结束。
 * @param {string} executable - 可执行文件路径。
 * @param {string[]} args - 参数列表。
 * @param {object} [options] - 进程选项。
 * @param {string} [options.cwd] - 工作目录。
 * @param {'inherit' | 'pipe' | 'ignore'} [options.stdio] - 标准输入输出模式。
 * @param {boolean} [options.shell] - 是否通过 shell 启动。
 * @param {boolean} [options.windowsHide] - Windows 下是否隐藏窗口。
 * @returns {Promise<{code: number | null, signal: string | null}>} 退出结果。
 */
export function runProcess(executable, args, { cwd = PROJECT_ROOT, stdio = "inherit", shell = false, windowsHide = true } = {}) {
    return new Promise((resolve, reject) => {
        let child;
        try {
            child = spawn(executable, args, { cwd, stdio, shell, windowsHide });
        } catch (error) {
            reject(error);
            return;
        }
        child.once("error", reject);
        child.once("close", (code, signal) => resolve({ code, signal }));
    });
}
