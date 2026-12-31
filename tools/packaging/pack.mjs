/**
 * @file pack.mjs
 * @description 客户端打包自动化入口：编排 Cocos 构建、OSS 上传校验和微信小游戏代码上传。
 * @category 打包自动化
 */

import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
    DEFAULT_CONFIG_PATH,
    createPackPlan,
    preflightEnvironment,
    runProcess,
    validateArtifact,
} from "./core.mjs";
import { createOssClient, uploadRemoteFiles, verifyRemoteFiles } from "./oss.mjs";
import { uploadWechat } from "./wechat.mjs";

/**
 * @constant {string[]} COMMANDS - 支持的子命令。
 * @private
 */
const COMMANDS = Object.freeze(["all", "build", "remote", "wechat"]);

/**
 * @constant {Record<string, string[]>} STAGES_BY_COMMAND - 每个子命令包含的阶段。
 * @private
 */
const STAGES_BY_COMMAND = Object.freeze({
    all: ["build", "remote", "wechat"],
    build: ["build"],
    remote: ["remote"],
    wechat: ["wechat"],
});

/**
 * @description 向标准输出写一条普通日志。
 * @param {string} message - 日志内容。
 * @returns {void}
 * @private
 */
function logInfo(message) {
    process.stdout.write(`[打包] ${message}\n`);
}

/**
 * @description 向标准输出写一条警告日志。
 * @param {string} message - 日志内容。
 * @returns {void}
 * @private
 */
function logWarn(message) {
    process.stdout.write(`[打包][警告] ${message}\n`);
}

/**
 * @description 把字节数格式化为便于阅读的单位。
 * @param {number} bytes - 字节数。
 * @returns {string} 格式化文本。
 * @private
 */
function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) {
        return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
    }
    if (bytes >= 1024) {
        return `${(bytes / 1024).toFixed(1)} KiB`;
    }
    return `${bytes} B`;
}

/**
 * @description 返回命令行帮助文本。
 * @returns {string} 帮助文本。
 * @private
 */
function usageText() {
    return [
        "用法：node tools/packaging/pack.mjs [all|build|remote|wechat] [选项]",
        "",
        "子命令：",
        "  all      构建、上传 OSS、校验远程资源、上传微信（默认）",
        "  build    仅执行 Cocos Creator 构建并校验产物",
        "  remote   复用当前构建产物，上传 remote 到 OSS 并校验",
        "  wechat   复用当前构建产物，上传微信小游戏代码",
        "",
        "选项：",
        "  --version <版本号>  覆盖本次版本号，不修改配置文件",
        "  --config <路径>     指定打包配置，默认使用本地 ignored 配置",
        "  --dry-run           只做配置、工具和密钥预检并打印计划，不构建、不上传",
        "  -h, --help          显示帮助",
        "",
        "示例：",
        "  npm run package:all -- --version 0.0.3",
        "  npm run package:dry-run",
        "",
    ].join("\n");
}

/**
 * @description 解析命令行参数，不产生任何副作用。
 * @param {string[]} argv - 命令行参数列表。
 * @returns {{command: string, configPath: string, versionOverride: string | null, dryRun: boolean, help: boolean}} 解析结果。
 */
export function parseArguments(argv) {
    const options = {
        command: "all",
        configPath: DEFAULT_CONFIG_PATH,
        versionOverride: null,
        dryRun: false,
        help: false,
    };
    let commandSeen = false;
    for (let index = 0; index < argv.length; index++) {
        const argument = argv[index];
        if (argument === "--help" || argument === "-h") {
            options.help = true;
            continue;
        }
        if (argument === "--dry-run") {
            options.dryRun = true;
            continue;
        }
        if (argument === "--version" || argument.startsWith("--version=")) {
            const value = argument === "--version" ? argv[++index] : argument.slice("--version=".length);
            if (!value || (argument === "--version" && value.startsWith("-"))) {
                throw new Error("--version 需要提供一个版本号");
            }
            options.versionOverride = value;
            continue;
        }
        if (argument === "--config" || argument.startsWith("--config=")) {
            const value = argument === "--config" ? argv[++index] : argument.slice("--config=".length);
            if (!value) {
                throw new Error("--config 需要提供一个配置路径");
            }
            options.configPath = path.resolve(value);
            continue;
        }
        if (argument.startsWith("-")) {
            throw new Error(`未知选项：${argument}`);
        }
        if (commandSeen) {
            throw new Error(`只能指定一个子命令，多余参数：${argument}`);
        }
        if (!COMMANDS.includes(argument)) {
            throw new Error(`未知子命令：${argument}`);
        }
        options.command = argument;
        commandSeen = true;
    }
    return options;
}

/**
 * @description 打印本次打包计划，不输出任何密钥值。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {void}
 * @private
 */
function printPlan(plan) {
    logInfo(`版本：${plan.version}`);
    logInfo(`Cocos 构建模板：${plan.templatePath}`);
    logInfo(`运行构建配置：${plan.generatedConfigPath}（仅替换 server）`);
    logInfo(`构建产物目录：${plan.artifactDir}`);
    logInfo(`微信 AppID：${plan.appid}`);
    logInfo(`远程资源地址：${plan.oss.remoteUrl}`);
    logInfo(`OSS 上传目录：oss://${plan.oss.bucket}/${plan.oss.uploadPrefix}/（地域 ${plan.oss.region}）`);
    logInfo(`微信上传方式：${plan.wechat.uploader}`);
    if (plan.wechat.uploader === "miniprogram-ci") {
        logInfo(`微信上传密钥：${plan.wechat.privateKeyPath}`);
    } else {
        logInfo(`开发者工具 CLI：${plan.wechat.devtools.executable}`);
    }
    logInfo("OSS 凭证：已配置（不输出具体值）");
}

/**
 * @description 写入运行用 Cocos 构建配置，仅替换模板里的 server。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<void>}
 * @private
 */
async function writeGeneratedConfig(plan) {
    await fs.mkdir(path.dirname(plan.generatedConfigPath), { recursive: true });
    await fs.writeFile(plan.generatedConfigPath, `${JSON.stringify(plan.generatedConfig, null, 4)}\n`, "utf8");
}

/**
 * @description 阶段 1：生成构建配置、清理旧产物、调用 Cocos Creator 并校验产物。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<{artifactDir: string, remoteFiles: Array<Record<string, any>>, settingsFiles: string[]}>} 产物信息。
 * @private
 */
async function buildProject(plan) {
    logInfo("阶段 1/3：Cocos Creator 构建");
    await writeGeneratedConfig(plan);
    await fs.rm(plan.artifactDir, { recursive: true, force: true });
    logInfo(`已生成运行构建配置：${plan.generatedConfigPath}`);
    logInfo("正在调用 Cocos Creator，等待构建进程结束...");
    let result;
    try {
        result = await runProcess(
            plan.cocos.executable,
            ["--project", plan.projectRoot, "--build", `configPath=${plan.generatedConfigPath}`],
            { cwd: plan.projectRoot, stdio: "inherit", shell: false, windowsHide: false }
        );
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`启动 Cocos Creator 失败：${reason}`);
    }
    if (result.code !== 36) {
        throw new Error(
            `Cocos Creator 构建失败（退出码 ${result.code ?? "空"}${result.signal ? `，信号 ${result.signal}` : ""}）；32=参数不合法，34=构建异常，36=成功`
        );
    }
    logInfo("Cocos Creator 构建成功（退出码 36）");
    const artifact = await validateArtifact(plan);
    logInfo(`构建产物校验通过：${artifact.remoteFiles.length} 个远程文件，资源地址 ${plan.oss.remoteUrl}`);
    return artifact;
}

/**
 * @description 阶段 2：上传远程资源到 OSS，并通过公网 HEAD 校验。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {{remoteFiles: Array<Record<string, any>>}} artifact - 校验后的构建产物。
 * @returns {Promise<void>}
 * @private
 */
async function runRemote(plan, artifact) {
    const files = artifact.remoteFiles;
    const totalBytes = files.reduce((total, file) => total + file.size, 0);
    logInfo(`阶段 2/3：上传 remote 到 OSS（${files.length} 个文件，${formatBytes(totalBytes)}）`);
    const client = await createOssClient(plan);
    const uploadMilestone = Math.max(1, Math.ceil(files.length / 10));
    const uploadResult = await uploadRemoteFiles({
        plan,
        files,
        client,
        onProgress: ({ completed, total }) => {
            if (completed === total || completed % uploadMilestone === 0) {
                logInfo(`OSS 上传进度：${completed}/${total}`);
            }
        },
        onRetry: ({ file, attempt }) => {
            logWarn(`上传失败，准备第 ${attempt + 1} 次尝试：${file.relativePath}`);
        },
    });
    logInfo(`OSS 上传完成：${uploadResult.uploadedCount} 个文件，${formatBytes(uploadResult.totalBytes)}`);
    logInfo(plan.oss.verify.allObjects ? "开始逐个校验远程资源公网 URL..." : "开始抽样校验远程资源公网 URL...");
    const verifyMilestone = Math.max(1, Math.ceil(files.length / 10));
    const verifyResult = await verifyRemoteFiles({
        files,
        allObjects: plan.oss.verify.allObjects,
        concurrency: plan.oss.verify.concurrency,
        onProgress: ({ completed, total }) => {
            if (completed === total || completed % verifyMilestone === 0) {
                logInfo(`远程校验进度：${completed}/${total}`);
            }
        },
    });
    logInfo(`远程资源校验通过：${verifyResult.verifiedCount}/${verifyResult.total}（已确认公网可读）`);
}

/**
 * @description 阶段 3：准备不含 remote 的上传目录并上传微信代码。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<Record<string, any>>} 上传结果。
 * @private
 */
async function runWechat(plan) {
    logInfo("阶段 3/3：上传微信小游戏代码");
    const result = await uploadWechat(plan, { log: (message) => logInfo(`微信：${message}`) });
    logInfo(`微信代码上传完成：${result.uploader}，版本 ${plan.version}`);
    logInfo("微信后台收到的是开发版本；提审、体验和正式发布需在微信平台继续操作。");
    return result;
}

/**
 * @description 执行一次打包命令。
 * @param {Record<string, any>} options - 命令行选项。
 * @returns {Promise<void>}
 */
export async function execute(options) {
    if (options.help) {
        process.stdout.write(usageText());
        return;
    }
    const stages = STAGES_BY_COMMAND[options.command];
    const plan = await createPackPlan({ configPath: options.configPath, versionOverride: options.versionOverride });
    printPlan(plan);
    if (options.dryRun) {
        logInfo("预演模式：仅校验配置、工具和密钥，不写入文件、不构建、不上传");
        await preflightEnvironment(plan, stages);
        if (options.command === "remote" || options.command === "wechat") {
            const artifact = await validateArtifact(plan);
            logInfo(`现有构建产物校验通过：${artifact.remoteFiles.length} 个远程文件`);
        }
        logInfo("预演完成");
        return;
    }
    await preflightEnvironment(plan, stages);
    if (options.command === "build") {
        await buildProject(plan);
        logInfo("构建阶段完成");
        return;
    }
    if (options.command === "remote") {
        const artifact = await validateArtifact(plan);
        logInfo(`现有构建产物校验通过：${artifact.remoteFiles.length} 个远程文件`);
        await runRemote(plan, artifact);
        logInfo("远程资源阶段完成");
        return;
    }
    if (options.command === "wechat") {
        const artifact = await validateArtifact(plan);
        logInfo(`现有构建产物校验通过：${artifact.remoteFiles.length} 个远程文件`);
        await runWechat(plan);
        logInfo("微信上传阶段完成");
        return;
    }
    const artifact = await buildProject(plan);
    await runRemote(plan, artifact);
    await runWechat(plan);
    logInfo(`全部完成：版本 ${plan.version}，远程资源地址 ${plan.oss.remoteUrl}`);
}

/**
 * @description 解析命令行并执行，错误由入口统一输出。
 * @param {string[]} argv - 命令行参数。
 * @returns {Promise<void>}
 */
export async function main(argv = process.argv.slice(2)) {
    const options = parseArguments(argv);
    await execute(options);
}

const isMainModule = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMainModule) {
    main().catch((error) => {
        const reason = error instanceof Error ? error.message : String(error);
        process.stderr.write(`[打包][失败] ${reason}\n`);
        process.exitCode = 1;
    });
}
