import { startLoadingTask, updateLoadingTask, finishLoadingTask, failLoadingTask, loadingPort } from './loading.js';

/** GLTFLoader.load 的原生下载回调，完成回调已包含 GLB 解析/贴图解码。 */
export function loadModelWithProgress(loader, url, label, foreground = true) {
    const token = foreground ? startLoadingTask('model:' + url, label, 'models', false) : null;
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => finish(new Error('模型下载或解析超过 25 秒，已使用备用外观')), 25000);
        function finish(error, gltf) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) {
                failLoadingTask(token, '模型加载失败或超时，已使用备用外观');
                reject(error);
            } else {
                finishLoadingTask(token);
                resolve(gltf);
            }
        }
        try {
            loader.load(url, (gltf) => finish(null, gltf), (event) => {
                if (settled) return;
                updateLoadingTask(token, event.loaded, event.lengthComputable ? event.total : 0);
                if (token && event.lengthComputable && event.total > 0 && event.loaded >= event.total) {
                    loadingPort()?.stage('models', '解析模型与解码贴图');
                }
            }, (error) => finish(error));
        } catch (error) { finish(error); }
    });
}
