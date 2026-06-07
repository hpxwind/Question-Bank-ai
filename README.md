# QuestionBank

An intelligent question bank system for English learning, supporting multiple-choice cloze exercises and reading comprehension practice.

## Structure

```
├── English/          # English question bank (web app)
│   ├── index.html    # Main entry, double-click to open
│   ├── css/          # Stylesheets
│   ├── js/           # Application logic
│   └── data/         # Question data (JSON)
├── Agent/            # AI question generator
│   ├── question_generator.py  # CLI tool
│   ├── app_generator.py       # Streamlit web UI
│   └── output/                # Generated questions
└── MarxistPrinciples/ # Marxist Principles question bank
```

## English Question Bank

An offline web app for practicing English exercises.

### Features

- **Cloze (选词填空)**: Fill-in-the-blank exercises with 4 options per question
- **Reading (阅读理解)**: Passage-based multiple-choice comprehension
- **Import/Export**: Support importing custom question banks
- **Offline Ready**: Double-click `index.html` to open, no server needed

### Usage

Just open `English/index.html` in any browser.

### Question Format

Cloze questions (`data/cloze/*.json`):
```json
[
  {
    "question": "The professor ___ the lecture.",
    "options": ["delivered", "delivering", "delivery", "delivers"],
    "answer": 0,
    "translation": "教授进行了讲座。",
    "grammar": "Simple past tense",
    "optionAnalysis": ["correct", "wrong form", "noun form", "wrong tense"]
  }
]
```

Reading questions (`data/reading/*.json`):
```json
[
  {
    "passage": "The passage text...",
    "questions": [
      {
        "question": "What is the main idea?",
        "options": ["A", "B", "C", "D"],
        "answer": 0
      }
    ],
    "keyPhrases": ["phrase1"],
    "grammarPoints": ["grammar1"],
    "vocabulary": ["word1"]
  }
]
```

## AI Question Generator

Automatically generate question banks from text files using AI.

### Requirements

```bash
cd Agent
pip install -r requirements_api.txt
```

### Environment Setup

Create `Agent/.env` with your API key:
```
DASHSCOPE_API_KEY=your_api_key_here
```

### Usage

**Command Line:**
```bash
# Generate all question types
python question_generator.py article.pdf "Book One"

# Generate cloze only (10 questions)
python question_generator.py words.txt "Vocabulary" cloze

# Generate reading only (2 passages)
python question_generator.py passage.md "Reading Practice" reading
```

**Web UI:**
```bash
streamlit run app_generator.py
```

### Supported Input Formats

- `.txt` - Plain text
- `.md` - Markdown
- `.pdf` - PDF documents

### Output

Generated JSON files are saved in `Agent/output/cloze/` and `Agent/output/reading/`, fully compatible with the English question bank.
