/**
 * @file wechat.mjs
 * @description 微信小游戏代码上传实现：支持 miniprogram-ci 和微信开发者工具 CLI；上传前排除远程资源目录。
 * @category 打包自动化
 */

import fs from "node:fs/promises";
import path from "node:path";
import { prepareWechatUploadDir, runProcess } from "./core.mjs";

/**
 * @description 把字节数格式化为便于阅读的单位。
 * @param {unknown} bytes - 字节数。
 * @returns {string} 格式化文本。
 * @private
 */
function formatBytes(bytes) {
    if (typeof bytes !== "number" || !Number.isFinite(bytes)) {
        return String(bytes);
    }
    if (bytes >= 1024 * 1024) {
        return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
    }
    if (bytes >= 1024) {
        return `${(bytes / 1024).toFixed(1)} KiB`;
    }
    return `${bytes} B`;
}

/**
 * @description 构造 miniprogram-ci 的 Project 与 upload 参数，不访问网络。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {string} projectPath - 不含 remote 的微信上传目录。
 * @returns {{projectOptions: Record<string, any>, uploadOptions: Record<string, any>}} 请求参数。
 */
export function buildCiRequest(plan, projectPath) {
    const projectOptions = {
        appid: plan.appid,
        type: plan.wechat.projectType,
        projectPath,
        privateKeyPath: plan.wechat.privateKeyPath,
        // 上传目录已排除 remote；保留 ignores 作为第二道保护，避免远程资源被打进小游戏包。
        ignores: [`${plan.oss.sourceDirPosix}/**/*`],
    };
    const uploadOptions = {
        version: plan.version,
        robot: plan.wechat.robot,
        threads: plan.wechat.threads,
    };
    if (plan.description) {
        uploadOptions.desc = plan.description;
    }
    if (plan.wechat.compileSettings !== null) {
        uploadOptions.setting = plan.wechat.compileSettings;
    }
    return { projectOptions, uploadOptions };
}

/**
 * @description 构造微信开发者工具 CLI 参数。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {string} projectPath - 不含 remote 的微信上传目录。
 * @returns {string[]} CLI 参数列表。
 */
export function buildDevtoolsArgs(plan, projectPath) {
    const args = ["--lang", "zh"];
    if (plan.wechat.devtools.port !== null) {
        args.push("--port", String(plan.wechat.devtools.port));
    }
    args.push("upload", "--project", projectPath, "--version", plan.version);
    if (plan.description) {
        args.push("--desc", plan.description);
    }
    return args;
}

/**
 * @description 调用 miniprogram-ci 上传代码。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {string} projectPath - 微信上传目录。
 * @param {(message: string) => void} log - 日志回调。
 * @returns {Promise<Record<string, any>>} miniprogram-ci 返回结果。
 * @private
 */
async function uploadViaMiniprogramCi(plan, projectPath, log) {
    const module = await import("miniprogram-ci");
    const ci = module.default ?? module;
    const { projectOptions, uploadOptions } = buildCiRequest(plan, projectPath);
    const project = new ci.Project(projectOptions);
    let lastMessage = "";
    const onProgressUpdate = (task) => {
        const message = typeof task === "string" ? task : task?.message;
        if (typeof message !== "string") {
            return;
        }
        const normalized = message.replace(/\s+/g, " ").trim();
        if (!normalized || normalized === lastMessage) {
            return;
        }
        lastMessage = normalized;
        log(normalized.length > 300 ? `${normalized.slice(0, 300)}...` : normalized);
    };
    return ci.upload({ ...uploadOptions, project, onProgressUpdate });
}

/**
 * @description 调用微信开发者工具 CLI 上传代码。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {string} projectPath - 微信上传目录。
 * @param {(message: string) => void} log - 日志回调。
 * @returns {Promise<{uploader: string, exitCode: number | null, stagingDir: string}>} 上传结果。
 * @private
 */
async function uploadViaDevtools(plan, projectPath, log) {
    const executable = plan.wechat.devtools.executable;
    const args = buildDevtoolsArgs(plan, projectPath);
    let result;
    if (process.platform === "win32" && /\.(?:bat|cmd)$/i.test(executable)) {
        const directory = path.dirname(executable);
        const nodeExecutable = path.join(directory, "node.exe");
        const cliScript = path.join(directory, "cli.js");
        let canUseNodeDirectly = true;
        try {
            await fs.access(nodeExecutable);
            await fs.access(cliScript);
        } catch (error) {
            canUseNodeDirectly = false;
        }
        if (canUseNodeDirectly) {
            log("通过开发者工具自带的 Node.js 直接执行 cli.js");
            result = await runProcess(nodeExecutable, [cliScript, ...args], { cwd: directory, stdio: "inherit", shell: false });
        } else {
            log("直接调用开发者工具 CLI 入口");
            result = await runProcess(executable, args, { stdio: "inherit", shell: true });
        }
    } else {
        result = await runProcess(executable, args, { stdio: "inherit", shell: false });
    }
    if (result.code !== 0) {
        throw new Error(
            `微信开发者工具 CLI 上传失败：退出码 ${result.code ?? "空"}${result.signal ? `，信号 ${result.signal}` : ""}`
        );
    }
    return { uploader: "devtools-cli", exitCode: result.code, stagingDir: projectPath };
}

/**
 * @description 准备不含 remote 的上传目录并调用所选微信上传方式。
 * @param {Record<string, any>} plan - 打包计划。
 * @param {object} options - 上传选项。
 * @param {(message: string) => void} options.log - 日志回调。
 * @returns {Promise<Record<string, any>>} 上传结果。
 */
export async function uploadWechat(plan, { log }) {
    const stagingDir = await prepareWechatUploadDir(plan);
    log(`微信上传目录已准备：${stagingDir}（已排除 ${plan.oss.sourceDir}）`);
    log(`上传方式：${plan.wechat.uploader}，版本：${plan.version}，AppID：${plan.appid}`);
    try {
        if (plan.wechat.uploader === "miniprogram-ci") {
            const result = await uploadViaMiniprogramCi(plan, stagingDir, log);
            const packageInfo = Array.isArray(result?.subPackageInfo) ? result.subPackageInfo : [];
            if (packageInfo.length > 0) {
                const summary = packageInfo
                    .map((item) => `${item.name ?? "未知"} ${formatBytes(item.size)}`)
                    .join("，");
                log(`代码包信息：${summary}`);
            }
            return { uploader: "miniprogram-ci", stagingDir, version: plan.version, result };
        }
        if (plan.wechat.uploader === "devtools-cli") {
            return uploadViaDevtools(plan, stagingDir, log);
        }
        throw new Error(`不支持的微信上传方式：${plan.wechat.uploader}`);
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        throw new Error(`微信代码上传失败：${reason}`);
    }
}
