(function () {
    var content = document.getElementById('content');
    var fileSelector = document.getElementById('fileSelector');

    var currentFile = null;
    var currentQuestions = [];
    var currentIndex = 0;
    var answered = {};
    var results = {};
    var selectedOptions = {};
    var judgeSelection = {};

    var typeLabels = {
        single: '单选题',
        multiple: '多选题',
        judge: '判断题',
        fill: '填空题'
    };

    function init() {
        var files = Object.keys(QUESTIONS_DATA).sort(function (a, b) {
            return parseInt(a) - parseInt(b);
        });
        files.forEach(function (f) {
            var btn = document.createElement('button');
            btn.className = 'file-btn';
            btn.textContent = '第' + f + '部分';
            btn.setAttribute('data-file', f);
            btn.addEventListener('click', function () {
                selectFile(f);
            });
            fileSelector.appendChild(btn);
        });
        showWelcome();
    }

    function showWelcome() {
        content.innerHTML =
            '<div class="welcome">' +
            '<h2>请选择部分开始测试</h2>' +
            '<p>点击上方按钮选择题目范围</p>' +
            '</div>';
    }

    function selectFile(file) {
        currentFile = file;
        currentQuestions = QUESTIONS_DATA[file] || [];
        currentIndex = 0;
        answered = {};
        results = {};
        selectedOptions = {};
        judgeSelection = {};

        document.querySelectorAll('.file-btn').forEach(function (btn) {
            btn.classList.toggle('active', btn.getAttribute('data-file') === file);
        });

        if (currentQuestions.length > 0) {
            renderQuestion();
        } else {
            content.innerHTML =
                '<div class="welcome"><h2>该部分暂无题目</h2></div>';
        }
    }

    function escapeHtml(text) {
        var div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function renderQuestion() {
        var q = currentQuestions[currentIndex];
        var isAnswered = answered[currentIndex];
        var result = results[currentIndex];
        var totalAnswered = Object.keys(answered).length;
        var totalCorrect = 0;
        for (var k in results) {
            if (results[k]) totalCorrect++;
        }

        var html = '';

        // Progress
        html +=
            '<div class="progress-bar">' +
            '<span>第 ' + (currentIndex + 1) + ' / ' + currentQuestions.length + ' 题</span>' +
            '<span>已答 ' + totalAnswered + ' 题 | 正确 ' + totalCorrect + ' 题</span>' +
            '</div>';

        // Question card
        html += '<div class="question-card">';
        html +=
            '<div class="question-header">' +
            '<span class="question-num">' + q.id + '.</span>' +
            '<span class="question-type">' + (typeLabels[q.type] || q.type) + '</span>' +
            '</div>';
        html += '<div class="question-text">' + escapeHtml(q.question) + '</div>';

        if (q.type === 'judge') {
            html += renderJudgeOptions(q, isAnswered, result);
        } else {
            html += renderChoiceOptions(q, isAnswered, result);
        }

        // Actions
        html += '<div class="actions">';
        html +=
            '<button class="submit-btn" ' + (isAnswered ? 'disabled' : '') + ' id="submitBtn">' +
            (isAnswered ? '已提交' : '提交答案') +
            '</button>';
        if (isAnswered) {
            html +=
                '<span class="result ' + (result ? 'correct' : 'wrong') + '">' +
                (result ? '✓ 正确' : '✗ 错误') +
                '</span>';
        }
        html += '</div>';
        html += '</div>';

        // Navigation
        html += '<div class="nav">';
        html +=
            '<button class="nav-btn" ' + (currentIndex === 0 ? 'disabled' : '') + ' id="prevBtn">上一题</button>';
        html +=
            '<button class="nav-btn" ' + (currentIndex === currentQuestions.length - 1 ? 'disabled' : '') + ' id="nextBtn">下一题</button>';
        html += '</div>';

        // Quick nav
        html += '<div class="quick-nav" id="quickNav">';
        for (var i = 0; i < currentQuestions.length; i++) {
            var cls = 'quick-nav-item';
            if (i === currentIndex) cls += ' current';
            if (answered[i] !== undefined) {
                cls += results[i] ? ' answered-correct' : ' answered-wrong';
            }
            html += '<button class="' + cls + '" data-idx="' + i + '">' + (i + 1) + '</button>';
        }
        html += '</div>';

        content.innerHTML = html;

        // Bind events
        document.getElementById('submitBtn').addEventListener('click', submitAnswer);
        document.getElementById('prevBtn').addEventListener('click', prevQuestion);
        document.getElementById('nextBtn').addEventListener('click', nextQuestion);

        // Option click events
        document.querySelectorAll('[data-option]').forEach(function (el) {
            el.addEventListener('click', function () {
                if (answered[currentIndex]) return;
                toggleOption(el.getAttribute('data-option'));
            });
        });

        // Judge click events
        document.querySelectorAll('[data-judge]').forEach(function (el) {
            el.addEventListener('click', function () {
                if (answered[currentIndex]) return;
                selectJudge(el.getAttribute('data-judge'));
            });
        });

        // Quick nav click events
        document.querySelectorAll('[data-idx]').forEach(function (el) {
            el.addEventListener('click', function () {
                currentIndex = parseInt(el.getAttribute('data-idx'));
                renderQuestion();
            });
        });
    }

    function renderChoiceOptions(q, isAnswered, result) {
        var isMultiple = q.type === 'multiple';
        var correctLetters = q.answer.split('');
        var sel = selectedOptions[currentIndex] || [];

        var html = '<div class="options">';
        q.options.forEach(function (opt) {
            var cls = 'option';
            var isCorrectOpt = correctLetters.indexOf(opt.label) >= 0;
            var isSelected = sel.indexOf(opt.label) >= 0;

            if (isAnswered) {
                if (isCorrectOpt) {
                    cls += isSelected ? ' correct' : ' missed';
                } else if (isSelected) {
                    cls += ' wrong';
                }
            } else if (isSelected) {
                cls += ' selected';
            }

            var inputType = isMultiple ? 'checkbox' : 'radio';
            html +=
                '<div class="' + cls + '" data-option="' + opt.label + '">' +
                '<input type="' + inputType + '" ' +
                (isSelected ? 'checked ' : '') +
                (isAnswered ? 'disabled ' : '') +
                'tabindex="-1">' +
                '<span class="option-label">' + opt.label + '.</span>' +
                '<span class="option-text">' + escapeHtml(opt.text) + '</span>' +
                '</div>';
        });
        html += '</div>';
        return html;
    }

    function renderJudgeOptions(q, isAnswered, result) {
        var correctAnswer = q.answer;
        var sel = judgeSelection[currentIndex] || null;

        var html = '<div class="judge-options">';
        ['对', '错'].forEach(function (val) {
            var cls = 'judge-btn';
            if (isAnswered) {
                if (val === correctAnswer) cls += ' correct';
                if (val === sel && val !== correctAnswer) cls += ' wrong';
            } else if (val === sel) {
                cls += ' selected';
            }
            html +=
                '<div class="' + cls + '" data-judge="' + val + '">' + val + '</div>';
        });
        html += '</div>';
        return html;
    }

    function toggleOption(label) {
        var q = currentQuestions[currentIndex];
        if (!selectedOptions[currentIndex]) selectedOptions[currentIndex] = [];

        if (q.type === 'multiple') {
            var idx = selectedOptions[currentIndex].indexOf(label);
            if (idx >= 0) {
                selectedOptions[currentIndex].splice(idx, 1);
            } else {
                selectedOptions[currentIndex].push(label);
            }
        } else {
            selectedOptions[currentIndex] = [label];
        }
        renderQuestion();
    }

    function selectJudge(val) {
        judgeSelection[currentIndex] = val;
        renderQuestion();
    }

    function submitAnswer() {
        var q = currentQuestions[currentIndex];

        if (q.type === 'judge') {
            var userAnswer = judgeSelection[currentIndex];
            if (!userAnswer) return;
            results[currentIndex] = userAnswer === q.answer;
        } else {
            var sel = selectedOptions[currentIndex] || [];
            if (sel.length === 0) return;
            var userStr = sel.slice().sort().join('');
            var correctStr = q.answer.split('').sort().join('');
            results[currentIndex] = userStr === correctStr;
        }

        answered[currentIndex] = true;
        renderQuestion();
    }

    function prevQuestion() {
        if (currentIndex > 0) {
            currentIndex--;
            renderQuestion();
        }
    }

    function nextQuestion() {
        if (currentIndex < currentQuestions.length - 1) {
            currentIndex++;
            renderQuestion();
        }
    }

    // Keyboard navigation
    document.addEventListener('keydown', function (e) {
        if (!currentQuestions.length) return;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        if (e.key === 'ArrowLeft' || e.key === 'a') {
            prevQuestion();
        } else if (e.key === 'ArrowRight' || e.key === 'd') {
            nextQuestion();
        } else if (e.key === 'Enter') {
            if (!answered[currentIndex]) {
                submitAnswer();
            }
        }
    });

    init();
})();
