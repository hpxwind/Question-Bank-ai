/**
 * 题库存储管理 - 处理JSON文件的加载、导入和缓存
 */

const Storage = {
    // 内置题库文件列表
    builtInBooks: {
        cloze: ['book-1.json', 'book-2.json'],
        reading: ['book-1.json', 'book-2.json']
    },

    // 已加载的题库缓存 { 'cloze/book-1': {...}, ... }
    cache: {},

    // 用户导入的题库索引 { 'cloze/book-3': 'book-3.json', ... }
    importedBooks: {
        cloze: {},
        reading: {}
    },

    /**
     * 初始化：加载内置题库索引 + 从localStorage恢复导入索引
     */
    init() {
        const saved = localStorage.getItem('englishQB_importedBooks');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                // 确保恢复的数据包含必要的 key
                this.importedBooks = {
                    cloze: parsed.cloze || {},
                    reading: parsed.reading || {}
                };
            } catch (e) {
                this.importedBooks = { cloze: {}, reading: {} };
            }
        }
    },

    /**
     * 获取所有可用的册列表
     */
    getBookList() {
        const importedCloze = this.importedBooks.cloze || {};
        const importedReading = this.importedBooks.reading || {};

        const cloze = [
            ...this.builtInBooks.cloze.map(f => ({
                key: 'cloze/' + f.replace('.json', ''),
                name: this._formatName(f),
                type: 'cloze',
                file: f,
                builtIn: true
            })),
            ...Object.entries(importedCloze).map(([key, file]) => ({
                key: 'cloze/' + key,
                name: this._formatName(file),
                type: 'cloze',
                file: file,
                builtIn: false
            }))
        ];

        const reading = [
            ...this.builtInBooks.reading.map(f => ({
                key: 'reading/' + f.replace('.json', ''),
                name: this._formatName(f),
                type: 'reading',
                file: f,
                builtIn: true
            })),
            ...Object.entries(importedReading).map(([key, file]) => ({
                key: 'reading/' + key,
                name: this._formatName(file),
                type: 'reading',
                file: file,
                builtIn: false
            }))
        ];

        return { cloze, reading };
    },

    /**
     * 加载题库数据（内置题库从 JS 内嵌数据读取，导入题库从 localStorage 读取）
     */
    async loadBook(type, key) {
        const cacheKey = type + '/' + key;
        console.log('[Storage] loadBook, cacheKey:', cacheKey, 'cached:', !!this.cache[cacheKey]);
        if (this.cache[cacheKey]) {
            return this.cache[cacheKey];
        }

        // 内置题库：直接从内嵌的 BUILTIN_BOOK_DATA 对象读取，无需 fetch
        if (this.builtInBooks[type]?.some(f => f.replace('.json', '') === key)) {
            const data = BUILTIN_BOOK_DATA[cacheKey];
            if (data) {
                this.cache[cacheKey] = data;
                return data;
            }
            throw new Error('内置题库数据不存在: ' + cacheKey);
        }

        // 导入题库：从 localStorage 读取
        if (this.importedBooks[type]?.[key]) {
            const data = this.loadImportedFromStorage(type, key);
            if (data) {
                return data;
            }
            throw new Error('导入题库数据不存在: ' + cacheKey);
        }

        throw new Error('题库不存在: ' + cacheKey);
    },

    /**
     * 导入题库JSON文件（按册）
     */
    async importBook(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    if (!data.type || !['cloze', 'reading'].includes(data.type)) {
                        reject(new Error('题库文件格式错误：缺少有效的 type 字段（cloze/reading）'));
                        return;
                    }
                    if (!data.bookId) {
                        reject(new Error('题库文件格式错误：缺少 bookId 字段'));
                        return;
                    }
                    resolve({ data, fileName: file.name });
                } catch (err) {
                    reject(new Error('JSON解析失败: ' + err.message));
                }
            };
            reader.onerror = () => reject(new Error('文件读取失败'));
            reader.readAsText(file);
        });
    },

    /**
     * 保存导入的题库
     */
    saveImportedBook(type, bookId, data) {
        const fileName = bookId + '.json';
        // 保存到缓存
        this.cache[type + '/' + bookId] = data;
        // 更新导入索引
        if (!this.importedBooks[type]) {
            this.importedBooks[type] = {};
        }
        this.importedBooks[type][bookId] = fileName;
        // 持久化到localStorage（只保存索引，数据在内存中）
        this._saveImportIndex();

        // 也保存完整数据到localStorage
        const storageKey = 'englishQB_data_' + type + '_' + bookId;
        localStorage.setItem(storageKey, JSON.stringify(data));
    },

    /**
     * 从localStorage加载导入的题库数据
     */
    loadImportedFromStorage(type, bookId) {
        const storageKey = 'englishQB_data_' + type + '_' + bookId;
        const saved = localStorage.getItem(storageKey);
        if (saved) {
            try {
                const data = JSON.parse(saved);
                this.cache[type + '/' + bookId] = data;
                return data;
            } catch (e) { /* ignore */ }
        }
        return null;
    },

    _saveImportIndex() {
        localStorage.setItem('englishQB_importedBooks', JSON.stringify(this.importedBooks));
    },

    _formatName(fileName) {
        let name = fileName.replace('.json', '');
        name = name.replace(/-/g, ' ').replace(/_/g, ' ');
        return name.replace(/\b\w/g, c => c.toUpperCase());
    }
};
