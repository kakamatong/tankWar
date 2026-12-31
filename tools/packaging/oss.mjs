/**
 * @file oss.mjs
 * @description 阿里云 OSS 上传与公网可读性校验实现。
 * @category 打包自动化
 */

import { guessContentType, runPool, withRetries } from "./core.mjs";

/**
 * @description 创建启用 V4 签名的 OSS 客户端。
 * @param {Record<string, any>} plan - 打包计划。
 * @returns {Promise<any>} ali-oss 客户端。
 */
export async function createOssClient(plan) {
    const module = await import("ali-oss");
    const OSS = module.default ?? module;
    const options = {
        region: plan.oss.region,
        bucket: plan.oss.bucket,
        accessKeyId: plan.oss.credentials.accessKeyId,
        accessKeySecret: plan.oss.credentials.accessKeySecret,
        secure: plan.oss.secure,
        authorizationV4: true,
    };
    if (plan.oss.credentials.securityToken) {
        options.stsToken = plan.oss.credentials.securityToken;
    }
    return new OSS(options);
}

/**
 * @description 上传全部远程资源，单个文件失败后重试，全部完成后返回统计。
 * @param {object} options - 上传选项。
 * @param {Record<string, any>} options.plan - 打包计划。
 * @param {Array<Record<string, any>>} options.files - 远程文件清单。
 * @param {any} options.client - OSS 客户端。
 * @param {(progress: {completed: number, total: number, file: Record<string, any>}) => void} [options.onProgress] - 进度回调。
 * @param {(info: {file: Record<string, any>, attempt: number, error: unknown}) => void} [options.onRetry] - 重试回调。
 * @param {number} [options.retryDelayMs] - 重试等待毫秒数。
 * @param {number} [options.maxAttempts] - 单个文件最大尝试次数。
 * @returns {Promise<{uploadedCount: number, totalBytes: number}>} 上传统计。
 */
export async function uploadRemoteFiles({
    plan,
    files,
    client,
    onProgress = null,
    onRetry = null,
    retryDelayMs = 500,
    maxAttempts = 3,
}) {
    if (!Array.isArray(files) || files.length === 0) {
        throw new Error("没有可上传的远程资源文件");
    }
    const uploadOptions = plan.oss.upload;
    const headers = { "Cache-Control": uploadOptions.cacheControl };
    const parallelParts = Math.min(4, uploadOptions.concurrency);
    let completed = 0;
    let totalBytes = 0;

    /**
     * @description 上传单个文件。
     * @param {Record<string, any>} file - 文件信息。
     * @returns {Promise<void>}
     * @private
     */
    async function uploadOne(file) {
        const commonOptions = { headers, mime: guessContentType(file.absolutePath) };
        try {
            await withRetries(
                async () => {
                    if (file.size >= uploadOptions.multipartThresholdBytes) {
                        await client.multipartUpload(file.key, file.absolutePath, {
                            ...commonOptions,
                            partSize: uploadOptions.partSizeBytes,
                            parallel: parallelParts,
                        });
                    } else {
                        await client.put(file.key, file.absolutePath, commonOptions);
                    }
                },
                {
                    maxAttempts,
                    delayMs: retryDelayMs,
                    onRetry: (attempt, error) => onRetry?.({ file, attempt, error }),
                }
            );
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(`OSS 上传失败（${file.relativePath}）：${reason}`);
        }
        completed++;
        totalBytes += file.size;
        onProgress?.({ completed, total: files.length, file });
    }

    await runPool(files, uploadOptions.concurrency, uploadOne);
    return { uploadedCount: completed, totalBytes };
}

/**
 * @description 通过公网 URL 的 HTTP HEAD 请求校验远程资源，确认可匿名读取且长度一致。
 * @param {object} options - 校验选项。
 * @param {Array<Record<string, any>>} options.files - 远程文件清单。
 * @param {boolean} [options.allObjects] - 是否校验全部文件；为 false 时只校验第一个文件。
 * @param {number} [options.concurrency] - 并发数。
 * @param {typeof fetch} [options.fetchImpl] - fetch 实现，测试时可替换。
 * @param {number} [options.timeoutMs] - 单次请求超时毫秒数。
 * @param {number} [options.retryDelayMs] - 重试等待毫秒数。
 * @param {number} [options.maxAttempts] - 单个文件最大尝试次数。
 * @param {(progress: {completed: number, total: number, file: Record<string, any>}) => void} [options.onProgress] - 进度回调。
 * @returns {Promise<{verifiedCount: number, total: number}>} 校验统计。
 */
export async function verifyRemoteFiles({
    files,
    allObjects = true,
    concurrency = 8,
    fetchImpl = globalThis.fetch,
    timeoutMs = 15000,
    retryDelayMs = 300,
    maxAttempts = 2,
    onProgress = null,
}) {
    if (!Array.isArray(files) || files.length === 0) {
        throw new Error("没有可校验的远程资源文件");
    }
    if (typeof fetchImpl !== "function") {
        throw new Error("当前 Node.js 环境不支持 fetch，无法校验远程资源");
    }
    const targets = allObjects ? files : files.slice(0, 1);
    let completed = 0;

    /**
     * @description 校验单个公网 URL。
     * @param {Record<string, any>} file - 文件信息。
     * @returns {Promise<void>}
     * @private
     */
    async function verifyOne(file) {
        try {
            await withRetries(
                async () => {
                    const response = await fetchImpl(file.url, {
                        method: "HEAD",
                        redirect: "follow",
                        signal: AbortSignal.timeout(timeoutMs),
                    });
                    if (!response.ok) {
                        throw new Error(`HTTP ${response.status}`);
                    }
                    const contentLength = response.headers.get("content-length");
                    if (contentLength !== null && Number(contentLength) !== file.size) {
                        throw new Error(`Content-Length 不一致（本地 ${file.size}，远程 ${contentLength}）`);
                    }
                },
                { maxAttempts, delayMs: retryDelayMs }
            );
        } catch (error) {
            const reason = error instanceof Error ? error.message : String(error);
            throw new Error(`远程资源校验失败（${file.url}）：${reason}`);
        }
        completed++;
        onProgress?.({ completed, total: targets.length, file });
    }

    await runPool(targets, concurrency, verifyOne);
    return { verifiedCount: completed, total: targets.length };
}
