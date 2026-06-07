/**
 * 主应用逻辑 - 一页一题、手动翻题、右侧题目列表
 */

const App = {
    currentBook: null,
    currentData: null,
    clozeState: {},        // { questionId: { selected, answered } }
    readingState: {},      // { passageId: { questionId: selected } }
    readingSubmitted: {},  // { passageId: true/false }
    currentClozeIndex: 0,  // 当前选词题索引
    currentPassageIndex: 0,// 当前阅读篇章索引

    init() {
        Storage.init();
        this._restoreImportedData();
        this.renderBookList();
        this.bindEvents();
        console.log('[App] 初始化完成，选词册数:', Storage.getBookList().cloze.length, '阅读册数:', Storage.getBookList().reading.length);
    },

    _restoreImportedData() {
        const imported = Storage.importedBooks;
        for (const type of ['cloze', 'reading']) {
            if (imported[type]) {
                for (const bookId of Object.keys(imported[type])) {
                    Storage.loadImportedFromStorage(type, bookId);
                }
            }
        }
    },

    /* ===== 渲染导航栏 ===== */
    renderBookList() {
        const lists = Storage.getBookList();
        this._renderNavList('clozeBookList', lists.cloze, 'cloze');
        this._renderNavList('readingBookList', lists.reading, 'reading');
    },

    _renderNavList(elementId, books, type) {
        const el = document.getElementById(elementId);
        if (books.length === 0) {
            el.innerHTML = '<li class="nav-empty">暂无题库</li>';
            return;
        }
        el.innerHTML = books.map(b => {
            const badge = b.builtIn ? '' : '<span class="book-badge">导入</span>';
            const activeClass = this.currentBook && this.currentBook.key === b.key ? ' active' : '';
            return `<li class="nav-item${activeClass}" data-type="${type}" data-key="${b.key.replace(type + '/', '')}">${b.name}${badge}</li>`;
        }).join('');
    },

    /* ===== 事件绑定 ===== */
    bindEvents() {
        document.getElementById('clozeBookList').addEventListener('click', (e) => {
            const li = e.target.closest('.nav-item');
            if (li) this.selectBook('cloze', li.dataset.key);
        });

        document.getElementById('readingBookList').addEventListener('click', (e) => {
            const li = e.target.closest('.nav-item');
            if (li) this.selectBook('reading', li.dataset.key);
        });

        document.getElementById('btnImport').addEventListener('click', () => {
            document.getElementById('importFileInput').click();
        });

        document.getElementById('importFileInput').addEventListener('change', (e) => {
            this.handleImport(e.target.files);
            e.target.value = '';
        });

        // 键盘导航
        document.addEventListener('keydown', (e) => {
            if (!this.currentData) return;
            if (e.key === 'ArrowLeft') this.goPrev();
            if (e.key === 'ArrowRight') this.goNext();
        });
    },

    /* ===== 选择册 ===== */
    async selectBook(type, key) {
        try {
            const data = await Storage.loadBook(type, key);
            this.currentBook = { type, key, name: data.bookName };
            this.currentData = data;
            this.clozeState = {};
            this.readingState = {};
            this.readingSubmitted = {};
            this.currentClozeIndex = 0;
            this.currentPassageIndex = 0;
            this.renderBookList();

            if (type === 'cloze') {
                this.renderCloze();
            } else {
                this.renderReading();
            }
        } catch (e) {
            console.error('[App] selectBook 出错:', e);
            this.showToast('加载失败: ' + e.message, 'error');
        }
    },

    /* ===== 顶部题号导航渲染 ===== */
    renderTopNav(type, total) {
        let dotsHtml = '';

        if (type === 'cloze') {
            for (let i = 0; i < total; i++) {
                const state = this.clozeState[this.currentData.questions[i].id];
                const answered = state && state.answered;
                const correct = answered && state.selected === this.currentData.questions[i].answer;
                const isActive = i === this.currentClozeIndex;
                let cls = 'number-dot';
                if (isActive) cls += ' active';
                if (answered) {
                    cls += correct ? ' done' : ' wrong-mark';
                }
                dotsHtml += `<button class="${cls}" data-idx="${i}">${i + 1}</button>`;
            }
        } else if (type === 'reading') {
            for (let i = 0; i < total; i++) {
                const p = this.currentData.passages[i];
                const isActive = i === this.currentPassageIndex;
                const submitted = this.readingSubmitted[p.id];
                const state = this.readingState[p.id] || {};
                let correctCount = 0;
                let totalQ = p.questions.length;
                if (submitted) {
                    p.questions.forEach(q => {
                        if (state[q.id] === q.answer) correctCount++;
                    });
                }
                let cls = 'number-dot';
                if (isActive) cls += ' active';
                if (submitted) {
                    cls += correctCount / totalQ >= 0.8 ? ' done' : ' wrong-mark';
                }
                dotsHtml += `<button class="${cls}" data-idx="${i}">${i + 1}</button>`;
            }
        }

        const prevDisabled = type === 'cloze'
            ? (this.currentClozeIndex === 0 ? 'disabled' : '')
            : (this.currentPassageIndex === 0 ? 'disabled' : '');
        const nextDisabled = type === 'cloze'
            ? (this.currentClozeIndex >= total - 1 ? 'disabled' : '')
            : (this.currentPassageIndex >= total - 1 ? 'disabled' : '');

        return `
            <div class="top-nav" id="topNav">
                <button class="nav-arrow" onclick="App.goPrev()" ${prevDisabled} title="上一题">◀</button>
                <div class="number-list">${dotsHtml}</div>
                <button class="nav-arrow" onclick="App.goNext()" ${nextDisabled} title="下一题">▶</button>
            </div>
        `;
    },

    _bindTopNav(type) {
        const topNav = document.getElementById('topNav');
        if (!topNav) return;
        topNav.querySelectorAll('.number-dot').forEach(dot => {
            dot.addEventListener('click', () => {
                const idx = parseInt(dot.dataset.idx);
                if (type === 'cloze') {
                    this.currentClozeIndex = idx;
                    this.renderCloze();
                } else {
                    this.currentPassageIndex = idx;
                    this.renderReading();
                }
            });
        });
    },

    /* ===== 上一题 / 下一题 ===== */
    goPrev() {
        if (!this.currentData) return;
        if (this.currentData.type === 'cloze') {
            if (this.currentClozeIndex > 0) {
                this.currentClozeIndex--;
                this.renderCloze();
            }
        } else {
            if (this.currentPassageIndex > 0) {
                this.currentPassageIndex--;
                this.renderReading();
            }
        }
    },

    goNext() {
        if (!this.currentData) return;
        if (this.currentData.type === 'cloze') {
            const total = this.currentData.questions.length;
            if (this.currentClozeIndex < total - 1) {
                this.currentClozeIndex++;
                this.renderCloze();
            }
        } else {
            const total = this.currentData.passages.length;
            if (this.currentPassageIndex < total - 1) {
                this.currentPassageIndex++;
                this.renderReading();
            }
        }
    },

    /* ===================== 选词填空 ===================== */
    renderCloze() {
        const data = this.currentData;
        const main = document.getElementById('mainContent');
        const questions = data.questions;
        const total = questions.length;
        const idx = this.currentClozeIndex;
        const q = questions[idx];

        // 初始化状态
        if (!this.clozeState[q.id]) {
            this.clozeState[q.id] = { selected: null, answered: false };
        }
        const state = this.clozeState[q.id];

        let html = `
            <div class="book-header">
                <h2>${data.bookName}</h2>
                <div class="book-meta">共 ${total} 道选词填空题</div>
            </div>
            ${this.renderTopNav('cloze', total)}
            <div class="question-view">
                <div class="question-card" data-qid="${q.id}">
                    <div class="question-number">第 ${idx + 1} 题 / 共 ${total} 题</div>
                    <div class="question-sentence">
                        ${this._formatSentence(q.sentence, q.id)}
                    </div>
                    <div class="options-grid" data-qid="${q.id}">
                        ${q.options.map((opt, oi) => this._renderClozeOption(q, oi)).join('')}
                    </div>
                </div>
                <div class="explanation-panel${state.answered ? ' show' : ''}" id="exp-${q.id}">
                    ${state.answered ? this._renderExplanation(q, state) : ''}
                </div>
            </div>
        `;

        main.innerHTML = html;

        // 绑定选项点击
        this._bindClozeOptions();

        // 绑定顶部导航
        this._bindTopNav('cloze');
    },

    _formatSentence(sentence, qid) {
        const state = this.clozeState[qid];
        if (state && state.answered) {
            const data = this.currentData;
            const q = data.questions.find(q => q.id === qid);
            const answerText = q.options[q.answer];
            const correct = state.selected === q.answer;
            const cls = correct ? 'correct' : 'wrong';
            return sentence.replace('______', `<span class="blank filled ${cls}">${answerText}</span>`);
        }
        return sentence.replace('______', '<span class="blank">______</span>');
    },

    _renderClozeOption(q, optionIndex) {
        const state = this.clozeState[q.id];
        const letters = ['A', 'B', 'C', 'D'];
        let cls = 'option-btn';
        const isAnswered = state && state.answered;

        if (isAnswered) {
            cls += ' disabled';
            if (optionIndex === q.answer) {
                cls += ' correct';
            } else if (optionIndex === state.selected && state.selected !== q.answer) {
                cls += ' wrong';
            }
        } else if (state && state.selected === optionIndex) {
            cls += ' selected';
        }

        return `
            <button class="${cls}" data-qid="${q.id}" data-oidx="${optionIndex}" ${isAnswered ? 'disabled' : ''}>
                <span class="option-letter">${letters[optionIndex]}</span>${q.options[optionIndex]}
            </button>
        `;
    },

    _bindClozeOptions() {
        document.querySelectorAll('.option-btn:not(.disabled)').forEach(btn => {
            btn.addEventListener('click', () => {
                const qid = parseInt(btn.dataset.qid);
                const oidx = parseInt(btn.dataset.oidx);
                this.answerCloze(qid, oidx);
            });
        });
    },

    answerCloze(qid, selectedIndex) {
        const state = this.clozeState[qid];
        if (state.answered) return;

        state.selected = selectedIndex;
        state.answered = true;

        const q = this.currentData.questions.find(q => q.id === qid);
        const idx = this.currentClozeIndex;

        // 更新选项样式
        const card = document.querySelector(`.question-card[data-qid="${qid}"]`);
        if (!card) return;
        const buttons = card.querySelectorAll('.option-btn');
        buttons.forEach((btn, i) => {
            btn.disabled = true;
            btn.classList.add('disabled');
            if (i === q.answer) {
                btn.classList.add('correct');
            } else if (i === selectedIndex && selectedIndex !== q.answer) {
                btn.classList.add('wrong');
            }
        });

        // 更新句子
        const sentenceDiv = card.querySelector('.question-sentence');
        sentenceDiv.innerHTML = this._formatSentence(q.sentence, qid);

        // 显示解析
        const expPanel = document.getElementById('exp-' + qid);
        expPanel.innerHTML = this._renderExplanation(q, state);
        expPanel.classList.add('show');

        // 刷新顶部导航
        const total = this.currentData.questions.length;
        this._refreshTopNav('cloze', total);
    },

    _renderExplanation(q, state) {
        const letters = ['A', 'B', 'C', 'D'];

        return `
            <div class="explanation-section">
                <div class="explanation-label">📝 句子翻译</div>
                <div class="explanation-text">${q.sentenceTranslation}</div>
            </div>
            <div class="explanation-section">
                <div class="explanation-label">📖 语法解析</div>
                <div class="explanation-text">${q.grammar}</div>
            </div>
            <div class="explanation-section">
                <div class="explanation-label">🔍 选项解析</div>
                <div class="explanation-options">
                    ${q.optionsExplanation.map((exp, i) => `
                        <div class="explanation-option${i === q.answer ? ' correct-opt' : ''}">
                            <span class="opt-letter">${letters[i]}.</span>${exp}
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    },

    _refreshTopNav(type, total) {
        const topNav = document.getElementById('topNav');
        if (!topNav) return;
        topNav.outerHTML = this.renderTopNav(type, total);
        this._bindTopNav(type);
    },

    /* ===================== 阅读理解 ===================== */
    renderReading() {
        const data = this.currentData;
        const main = document.getElementById('mainContent');
        const passages = data.passages;
        const total = passages.length;
        const idx = this.currentPassageIndex;
        const p = passages[idx];

        // 初始化状态
        if (!this.readingState[p.id]) {
            this.readingState[p.id] = {};
        }
        p.questions.forEach(q => {
            if (this.readingState[p.id][q.id] === undefined) {
                this.readingState[p.id][q.id] = null;
            }
        });
        if (this.readingSubmitted[p.id] === undefined) {
            this.readingSubmitted[p.id] = false;
        }

        const diffLabel = p.difficulty === 'easy' ? '简单' : '困难';
        const lenLabel = p.length === 'medium' ? '中等长度' : '正常长度';

        let html = `
            <div class="book-header">
                <h2>${data.bookName}</h2>
                <div class="book-meta">共 ${total} 篇阅读理解</div>
            </div>
            ${this.renderTopNav('reading', total)}
            <div class="reading-container">
                <div class="passage-card" id="passage-${p.id}">
                    <div class="passage-header">
                        <h3>Passage ${idx + 1}: ${p.title}</h3>
                        <div class="passage-tags">
                            <span class="passage-tag ${p.difficulty}">${diffLabel}</span>
                            <span class="passage-tag ${p.length}">${lenLabel}</span>
                        </div>
                    </div>
                    <div class="passage-content">${p.content}</div>

                    <div class="reading-questions">
                        ${p.questions.map((q, qi) => this._renderReadingQuestion(p, q, qi)).join('')}
                    </div>

                    <div class="reading-submit-area">
                        ${!this.readingSubmitted[p.id] ? `
                            <button class="btn btn-primary btn-sm" onclick="App.submitReading(${p.id})">提交答案</button>
                        ` : ''}
                    </div>

                    <div class="reading-result${this.readingSubmitted[p.id] ? ' show' : ''}" id="result-${p.id}">
                        ${this.readingSubmitted[p.id] ? this._renderReadingResult(p) : ''}
                    </div>

                    ${this.readingSubmitted[p.id] ? this._renderKnowledgePoints(p) : ''}
                </div>
            </div>
        `;

        main.innerHTML = html;

        // 绑定阅读选项点击
        this._bindReadingOptions();

        // 绑定顶部导航
        this._bindTopNav('reading');
    },

    _renderReadingQuestion(passage, q, index) {
        const state = this.readingState[passage.id];
        const selected = state ? state[q.id] : null;
        const letters = ['A', 'B', 'C', 'D'];
        const submitted = this.readingSubmitted[passage.id];

        return `
            <div class="reading-question-card" data-pid="${passage.id}" data-qid="${q.id}">
                <div class="q-header">Question ${index + 1}</div>
                <div class="q-text">${q.question}</div>
                <div class="reading-options">
                    ${q.options.map((opt, oi) => {
                        let cls = 'reading-option';
                        if (submitted) {
                            cls += ' disabled';
                            if (oi === q.answer) cls += ' correct';
                            else if (oi === selected && selected !== q.answer) cls += ' wrong';
                        } else if (oi === selected) {
                            cls += ' selected';
                        }
                        return `
                            <div class="${cls}" data-pid="${passage.id}" data-qid="${q.id}" data-oidx="${oi}">
                                <span class="opt-dot">${letters[oi]}</span>
                                <span>${opt}</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    },

    _bindReadingOptions() {
        document.querySelectorAll('.reading-option:not(.disabled)').forEach(opt => {
            opt.addEventListener('click', () => {
                const pid = parseInt(opt.dataset.pid);
                const qid = parseInt(opt.dataset.qid);
                const oidx = parseInt(opt.dataset.oidx);
                this.selectReadingOption(pid, qid, oidx);
            });
        });
    },

    selectReadingOption(passageId, questionId, optionIndex) {
        if (this.readingSubmitted[passageId]) return;

        if (!this.readingState[passageId]) {
            this.readingState[passageId] = {};
        }
        this.readingState[passageId][questionId] = optionIndex;

        // 更新UI
        const card = document.querySelector(`.reading-question-card[data-pid="${passageId}"][data-qid="${questionId}"]`);
        if (!card) return;
        const options = card.querySelectorAll('.reading-option');
        options.forEach((opt, i) => {
            opt.classList.toggle('selected', i === optionIndex);
        });
    },

    submitReading(passageId) {
        if (this.readingSubmitted[passageId]) return;

        const passage = this.currentData.passages.find(p => p.id === passageId);
        const state = this.readingState[passageId];

        // 检查是否所有题都选了
        const unanswered = passage.questions.filter(q => state[q.id] === null);
        if (unanswered.length > 0) {
            this.showToast(`还有 ${unanswered.length} 道题未作答`, 'error');
            return;
        }

        this.readingSubmitted[passageId] = true;

        // 更新选项样式
        const cards = document.querySelectorAll(`.reading-question-card[data-pid="${passageId}"]`);
        cards.forEach(card => {
            const qid = parseInt(card.dataset.qid);
            const q = passage.questions.find(q => q.id === qid);
            const selected = state[qid];
            const options = card.querySelectorAll('.reading-option');
            options.forEach((opt, i) => {
                opt.classList.add('disabled');
                if (i === q.answer) opt.classList.add('correct');
                else if (i === selected && selected !== q.answer) opt.classList.add('wrong');
            });
        });

        // 显示结果
        const resultDiv = document.getElementById('result-' + passageId);
        resultDiv.innerHTML = this._renderReadingResult(passage);
        resultDiv.classList.add('show');

        // 显示知识点
        const passageCard = document.getElementById('passage-' + passageId);
        const knowledgeDiv = document.createElement('div');
        knowledgeDiv.className = 'knowledge-section';
        knowledgeDiv.innerHTML = this._renderKnowledgePoints(passage);
        passageCard.appendChild(knowledgeDiv);

        // 隐藏提交按钮
        const submitBtn = passageCard.querySelector('.reading-submit-area .btn');
        if (submitBtn) submitBtn.remove();

        // 刷新顶部导航
        const total = this.currentData.passages.length;
        this._refreshTopNav('reading', total);
    },

    _renderReadingResult(passage) {
        const state = this.readingState[passage.id];
        let correct = 0;
        passage.questions.forEach(q => {
            if (state[q.id] === q.answer) correct++;
        });
        const total = passage.questions.length;
        const pct = correct / total;

        let scoreClass, emoji;
        if (pct >= 0.8) { scoreClass = 'good'; emoji = '🎉'; }
        else if (pct >= 0.4) { scoreClass = 'ok'; emoji = '📖'; }
        else { scoreClass = 'low'; emoji = '💪'; }

        return `
            ${emoji} 答题结果
            <div class="score ${scoreClass}">${correct} / ${total}</div>
            <div style="color:var(--text-secondary);font-size:13px;">
                ${pct >= 0.8 ? '非常棒！继续保持！' : pct >= 0.4 ? '还不错，加油！' : '别灰心，多练习！'}
            </div>
            ${passage.questions.map((q, i) => {
                const isCorrect = state[q.id] === q.answer;
                return `
                    <div style="text-align:left;margin-top:12px;padding:10px;background:var(--bg-tertiary);border-radius:4px;font-size:13px;">
                        <span style="color:${isCorrect ? 'var(--success)' : 'var(--danger)'};font-weight:600;">
                            ${isCorrect ? '✓' : '✗'} Q${i + 1}:
                        </span>
                        <span style="color:var(--text-secondary);">${q.explanation}</span>
                    </div>
                `;
            }).join('')}
        `;
    },

    _renderKnowledgePoints(passage) {
        let html = '<h4>📚 本篇知识点</h4><div class="knowledge-grid">';

        if (passage.keyPhrases && passage.keyPhrases.length > 0) {
            html += `
                <div class="knowledge-card">
                    <h5>🔑 关键短语</h5>
                    ${passage.keyPhrases.map(kp => `
                        <div class="knowledge-item">
                            <span class="kw">${kp.phrase}</span>
                            <span class="kw-meaning">${kp.meaning}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        if (passage.grammarPoints && passage.grammarPoints.length > 0) {
            html += `
                <div class="knowledge-card">
                    <h5>📖 语法点</h5>
                    ${passage.grammarPoints.map(gp => `
                        <div class="knowledge-item">
                            <span class="kw">${gp.point}</span>
                            <span class="kw-explanation">${gp.explanation}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        if (passage.vocabulary && passage.vocabulary.length > 0) {
            html += `
                <div class="knowledge-card">
                    <h5>📝 重点词汇</h5>
                    ${passage.vocabulary.map(v => `
                        <div class="knowledge-item">
                            <span class="kw">${v.word}</span>
                            <span class="kw-meaning">${v.meaning}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        html += '</div>';
        return html;
    },

    /* ===== 导入题库 ===== */
    async handleImport(files) {
        if (!files || files.length === 0) return;

        for (const file of files) {
            try {
                const { data, fileName } = await Storage.importBook(file);

                if (data.type === 'cloze') {
                    if (!data.questions || !Array.isArray(data.questions)) {
                        throw new Error('选词题格式错误：缺少 questions 数组');
                    }
                } else if (data.type === 'reading') {
                    if (!data.passages || !Array.isArray(data.passages)) {
                        throw new Error('阅读题格式错误：缺少 passages 数组');
                    }
                }

                Storage.saveImportedBook(data.type, data.bookId, data);
                this.showToast(`导入成功: ${data.bookName}`, 'success');
            } catch (e) {
                this.showToast(`导入失败 (${file.name}): ${e.message}`, 'error');
            }
        }

        this.renderBookList();
    },

    /* ===== Toast ===== */
    showToast(message, type) {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.className = 'toast ' + (type || '') + ' show';
        clearTimeout(toast._timeout);
        toast._timeout = setTimeout(() => {
            toast.classList.remove('show');
        }, 2500);
    }
};

// 启动应用
document.addEventListener('DOMContentLoaded', () => App.init());
