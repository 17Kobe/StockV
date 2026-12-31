/*! 股市村 StockV © 2026. All rights reserved. 未經授權禁止複製、改作、散布或用於 AI 訓練。Work ID: SV-c7ee8831b022 */
/**
 * 原生 Worker Pool 管理器
 * 專為 iOS Chrome 相容性設計，不使用 Comlink
 * 支援 JS 模組引用和併發數量控制
 */
import { t } from '../util.js';

export class WorkerPool {
    constructor(workerFactory, maxWorkers = navigator.hardwareConcurrency || 4, name = 'unnamed') {
        this.workerFactory = workerFactory; // Worker 工廠函數
        this.maxWorkers = maxWorkers; // iOS  Math.min(maxWorkers, 8);限制最多8個
        this.name = name; // pool 名稱，用於 log 區分不同 pool
        this.workers = [];
        this.availableWorkers = [];
        this.queue = [];
        this.activeJobs = 0;
        this.statusCallbacks = new Set();
        this.messageId = 0;
        this.pendingMessages = new Map(); // 追蹤待處理的訊息

        console.log(`🔧 初始化原生 Worker Pool: ${this.maxWorkers} workers`);
        this.initializeWorkers();
    }

    /**
     * 初始化 Workers
     */
    async initializeWorkers() {
        for (let i = 0; i < this.maxWorkers; i++) {
            try {
                // 使用工廠函數創建 Worker
                const worker = this.workerFactory();

                // 設定 Worker 訊息處理
                worker.onmessage = event => this.handleWorkerMessage(i, event);
                worker.onerror = error => this.handleWorkerError(i, error);

                this.workers.push({
                    worker,
                    busy: false,
                    index: i,
                    lastUsed: Date.now(),
                    currentMessageId: null,
                });
                this.availableWorkers.push(i);

                console.log(`✅ Worker ${i} 初始化成功`);
            } catch (error) {
                console.error(`❌ Worker ${i} 初始化失敗:`, error);
            }
        }

        console.log(`🎯 Worker Pool 初始化完成: ${this.workers.length}/${this.maxWorkers}`);
        this.notifyStatusChange();
    }

    /**
     * 處理 Worker 訊息
     */
    handleWorkerMessage(workerIndex, event) {
        const { messageId, result, error } = event.data;
        // Worker 裡沒有 window.I18n：錯誤訊息是中文原文，在這裡（主執行緒）翻譯
        if (typeof result?.error === 'string') result.error = t(result.error);

        if (this.pendingMessages.has(messageId)) {
            const { resolve, reject } = this.pendingMessages.get(messageId);
            this.pendingMessages.delete(messageId);

            // 清除該 Worker 目前處理中的訊息標記
            if (this.workers[workerIndex]) {
                this.workers[workerIndex].currentMessageId = null;
            }

            if (error) {
                reject(new Error(t(error)));
            } else {
                resolve(result);
            }

            // 釋放 Worker
            this.releaseWorker(workerIndex);
        }
    }

    /**
     * 處理 Worker 錯誤
     */
    handleWorkerError(workerIndex, error) {
        const reason = error?.message || error?.type || t('Worker 載入或執行失敗');
        console.error(`❌ Worker ${workerIndex} 發生錯誤:`, error);

        // 重點：立即 reject 此 Worker 處理中的任務，避免無回應而硬等到 30 秒超時
        const workerObj = this.workers[workerIndex];
        const pendingId = workerObj?.currentMessageId;
        if (pendingId != null && this.pendingMessages.has(pendingId)) {
            const { reject } = this.pendingMessages.get(pendingId);
            this.pendingMessages.delete(pendingId);
            if (workerObj) workerObj.currentMessageId = null;
            reject(new Error(t('Worker 錯誤：{reason}', { reason })));
        }

        // 釋放 Worker
        this.releaseWorker(workerIndex);

        // 重新創建 Worker (iOS 穩定性考量)
        this.recreateWorker(workerIndex);
    }

    /**
     * 重新創建 Worker (iOS 穩定性考量)
     */
    async recreateWorker(workerIndex) {
        try {
            const oldWorker = this.workers[workerIndex].worker;
            oldWorker.terminate();

            // 創建新的 Worker
            const newWorker = this.workerFactory();
            newWorker.onmessage = event => this.handleWorkerMessage(workerIndex, event);
            newWorker.onerror = error => this.handleWorkerError(workerIndex, error);

            this.workers[workerIndex] = {
                worker: newWorker,
                busy: false,
                index: workerIndex,
                lastUsed: Date.now(),
                currentMessageId: null,
            };

            console.log(`🔄 Worker ${workerIndex} 重新創建成功`);
        } catch (error) {
            console.error(`❌ Worker ${workerIndex} 重新創建失敗:`, error);
        }
    }

    /**
     * 執行任務
     * @param {string} method - Worker 方法名稱
     * @param {Object} params - 方法參數
     * @param {number} [timeout=60000] - 逾時毫秒數；行動裝置 CPU 較慢 + JIT 冷啟動，
     *   單支股票的 KDJ/RSI/週線 計算實測可達 30~50 秒，故預設 60 秒。
     */
    async executeTask(method, params = {}, timeout = 60000) {
        return new Promise((resolve, reject) => {
            const task = {
                method,
                params,
                resolve,
                reject,
                timeout,
                createdAt: Date.now(),
            };

            if (this.availableWorkers.length > 0) {
                this.processTask(task);
            } else {
                this.queue.push(task);
                const stockId = params.stockId ? ` stockId=${params.stockId}` : '';
                console.debug(
                    `⏳ [${this.name}] ${method}${stockId} 加入佇列 (queue=${this.queue.length})`
                );
            }
        });
    }

    /**
     * 處理任務
     */
    async processTask(task) {
        const workerIndex = this.availableWorkers.shift();
        const workerObj = this.workers[workerIndex];

        if (!workerObj || workerObj.busy) {
            // Worker 不可用，重新加入佇列
            this.queue.unshift(task);
            return;
        }

        workerObj.busy = true;
        workerObj.lastUsed = Date.now();
        this.activeJobs++;
        this.notifyStatusChange();

        // 生成唯一訊息 ID
        const messageId = ++this.messageId;
        // 記錄此 Worker 目前處理中的訊息，供 onerror 時能正確 reject
        workerObj.currentMessageId = messageId;

        // 設定超時處理
        const timeoutId = setTimeout(() => {
            if (this.pendingMessages.has(messageId)) {
                this.pendingMessages.delete(messageId);
                if (this.workers[workerIndex]) {
                    this.workers[workerIndex].currentMessageId = null;
                }
                task.reject(new Error(t('Worker 任務超時 ({ms}ms)', { ms: task.timeout })));
                this.releaseWorker(workerIndex);
                // 注意：逾時不重建 Worker。逾時多半是計算過久（行動裝置 CPU 慢），
                // 重建會迫使新 Worker 重新載入模組，在慢速裝置上造成「逾時→重建→再逾時」雪崩。
                // 維持原行為：重用該 Worker（已載入、可立即處理下一個任務）。
            }
        }, task.timeout);

        // 儲存 Promise resolver
        this.pendingMessages.set(messageId, {
            resolve: result => {
                clearTimeout(timeoutId);
                task.resolve(result);
            },
            reject: error => {
                clearTimeout(timeoutId);
                task.reject(error);
            },
        });

        // 發送任務到 Worker
        try {
            workerObj.worker.postMessage({
                messageId,
                method: task.method,
                params: task.params,
            });
        } catch (error) {
            this.pendingMessages.delete(messageId);
            clearTimeout(timeoutId);
            task.reject(error);
            this.releaseWorker(workerIndex);
        }
    }

    /**
     * 釋放 Worker
     */
    releaseWorker(workerIndex) {
        const workerObj = this.workers[workerIndex];
        if (workerObj && workerObj.busy) {
            workerObj.busy = false;
            this.availableWorkers.push(workerIndex);
            this.activeJobs--;
            this.notifyStatusChange();

            // 處理佇列中的下一個任務
            if (this.queue.length > 0) {
                const nextTask = this.queue.shift();
                setTimeout(() => this.processTask(nextTask), 0);
            }
        }
    }

    /**
     * 訂閱狀態變更通知
     */
    onStatusChange(callback) {
        this.statusCallbacks.add(callback);
        callback(this.getStatus()); // 立即回傳目前狀態
        return () => this.statusCallbacks.delete(callback); // 返回取消訂閱函數
    }

    /**
     * 通知狀態變更
     */
    notifyStatusChange() {
        const status = this.getStatus();
        for (const callback of this.statusCallbacks) {
            try {
                callback(status);
            } catch (error) {
                console.error('狀態回調執行錯誤:', error);
            }
        }
    }

    /**
     * 取得目前 Pool 狀態
     */
    getStatus() {
        const busyWorkers = this.workers.filter(w => w.busy).length;
        const totalWorkers = this.workers.length;
        const utilization = totalWorkers > 0 ? ((busyWorkers / totalWorkers) * 100).toFixed(1) : 0;

        return {
            totalWorkers: totalWorkers,
            availableWorkers: this.availableWorkers.length,
            busyWorkers: busyWorkers,
            queuedTasks: this.queue.length,
            activeJobs: this.activeJobs,
            pendingMessages: this.pendingMessages.size,
            utilization: utilization,
        };
    }

    /**
     * 終止所有 Workers
     */
    async terminate() {
        console.log('🔴 終止 Worker Pool...');

        // 清除所有待處理的訊息
        for (const [, { reject }] of this.pendingMessages) {
            reject(new Error(t('Worker Pool 正在終止')));
        }
        this.pendingMessages.clear();

        // 終止所有 Workers
        for (const workerObj of this.workers) {
            try {
                workerObj.worker.terminate();
            } catch (error) {
                console.error('終止 Worker 時發生錯誤:', error);
            }
        }

        // 清空所有狀態
        this.workers = [];
        this.availableWorkers = [];
        this.queue = [];
        this.activeJobs = 0;
        this.statusCallbacks.clear();

        console.log('✅ Worker Pool 已終止');
    }
}

/**
 * Worker Pool 管理器 - 全局單例
 */
class WorkerPoolManager {
    constructor() {
        this.pools = new Map();
        this.globalStatusCallbacks = new Set();
    }

    /**
     * 取得或創建 Worker Pool
     */
    getPool(name, workerFactory, maxWorkers) {
        if (!this.pools.has(name)) {
            const pool = new WorkerPool(workerFactory, maxWorkers, name);
            this.pools.set(name, pool);

            // 監聽 Pool 狀態變更
            pool.onStatusChange(status => {
                this.notifyGlobalStatusChange(name, status);
            });

            console.log(`📦 創建新的 Worker Pool: ${name}`);
        }
        return this.pools.get(name);
    }

    /**
     * 監聽所有 Pool 的狀態變更
     */
    onAllStatusChange(callback) {
        this.globalStatusCallbacks.add(callback);

        // 立即回傳目前所有 Pool 的狀態
        const allStatus = {};
        for (const [name, pool] of this.pools) {
            allStatus[name] = pool.getStatus();
        }
        callback(null, null, allStatus);

        return () => this.globalStatusCallbacks.delete(callback);
    }

    /**
     * 通知全局狀態變更
     */
    notifyGlobalStatusChange(poolName, status) {
        const allStatus = {};
        for (const [name, pool] of this.pools) {
            allStatus[name] = pool.getStatus();
        }

        for (const callback of this.globalStatusCallbacks) {
            try {
                callback(poolName, status, allStatus);
            } catch (error) {
                console.error('全局狀態回調執行錯誤:', error);
            }
        }
    }

    /**
     * 終止所有 Worker Pools
     */
    async terminateAll() {
        const promises = [];
        for (const [name, pool] of this.pools) {
            console.log(`🔴 終止 Worker Pool: ${name}`);
            promises.push(pool.terminate());
        }

        await Promise.all(promises);
        this.pools.clear();
        this.globalStatusCallbacks.clear();

        console.log('✅ 所有 Worker Pools 已終止');
    }

    /**
     * 取得所有 Pool 的狀態摘要
     */
    getAllStatus() {
        const status = {};
        for (const [name, pool] of this.pools) {
            status[name] = pool.getStatus();
        }
        return status;
    }
}

// 匯出全局單例
export const workerPoolManager = new WorkerPoolManager();
