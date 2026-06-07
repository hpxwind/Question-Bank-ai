"""
题库生成器 - 从 txt/md/pdf 文件中智能生成选词填空和阅读理解题目
单选自动 10 个一组，阅读自动 2 篇一组，输出兼容 English 的 JSON 格式
"""

import json
import os
import sys
from dotenv import load_dotenv
load_dotenv()

# 确保能找到同级的 model/utils 模块
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from model.factory import chat_model
from utils.file_handler import pdf_loader, txt_loader

# 选词填空的 JSON 模板
CLOZE_TEMPLATE = {
    "bookId": "",
    "bookName": "",
    "type": "cloze",
    "questions": []
}

# 阅读理解的 JSON 模板
READING_TEMPLATE = {
    "bookId": "",
    "bookName": "",
    "type": "reading",
    "passages": []
}


def load_file_content(filepath: str) -> str:
    """加载 txt/md/pdf 文件的文本内容"""
    ext = os.path.splitext(filepath)[1].lower()
    if ext == '.pdf':
        docs = pdf_loader(filepath)
        return '\n'.join(d.page_content for d in docs)
    elif ext in ('.txt', '.md'):
        return open(filepath, 'r', encoding='utf-8').read()
    else:
        raise ValueError(f"不支持的文件类型: {ext}，仅支持 txt, md, pdf")


def split_content_by_paragraphs(content: str, max_chars: int = 3000) -> list[str]:
    """将长文本按段落切分，每段不超过 max_chars"""
    paragraphs = content.split('\n\n')
    chunks = []
    current = ''
    for p in paragraphs:
        p = p.strip()
        if not p:
            continue
        if len(current) + len(p) < max_chars:
            current += p + '\n\n'
        else:
            if current:
                chunks.append(current.strip())
            current = p + '\n\n'
    if current:
        chunks.append(current.strip())
    return chunks


CLOZE_SYSTEM_PROMPT = """你是一名专业的英语题库出题老师。请根据提供的英语文章内容，生成选词填空（cloze）题目。

要求：
1. 严格生成 10 道选词填空题
2. 每道题从文章中选一个句子，挖掉一个关键词（用 ______ 替代）
3. 每道题提供 4 个选项（A B C D），其中只有 1 个正确答案
4. 正确答案的索引为 0-3（即 options 数组的下标）
5. 每道题必须包含：sentenceTranslation（中文翻译）、grammar（语法解析）、optionsExplanation（每个选项的解析，共4个）
6. 所有文本使用简体中文

请严格按照以下 JSON 格式输出，不要输出任何其他内容，直接输出 JSON 数组：

[
  {
    "sentence": "原文句子，挖空处用 ______ 表示",
    "options": ["选项A", "选项B", "选项C", "选项D"],
    "answer": 0,
    "sentenceTranslation": "句子的中文翻译",
    "grammar": "这道题的语法知识点解析",
    "optionsExplanation": [
      "A选项的解析",
      "B选项的解析", 
      "C选项的解析",
      "D选项的解析"
    ]
  }
]
"""


READING_SYSTEM_PROMPT = """你是一名专业的英语题库出题老师。请根据提供的英语文章内容，生成阅读理解（reading）题目。

要求：
1. 严格生成 2 篇阅读理解（passages）
2. 每篇文章包含：标题、正文内容、5道选择题
3. 每道选择题提供 4 个选项，正确答案索引为 0-3
4. 每道题包含 explanation（解析）
5. 每篇文章还需包含：
   - difficulty: "easy" 或 "hard"
   - length: "medium" 或 "long"
   - keyPhrases: 关键短语数组（每个包含 phrase 和 meaning）
   - grammarPoints: 语法点数组（每个包含 point 和 explanation）
   - vocabulary: 重点词汇数组（每个包含 word 和 meaning）
6. 所有文本使用简体中文

请严格按照以下 JSON 格式输出，不要输出任何其他内容，直接输出 JSON 数组：

[
  {
    "title": "文章标题",
    "difficulty": "easy",
    "length": "medium",
    "content": "文章正文内容（保留原文格式，段落用 \\n\\n 分隔）",
    "keyPhrases": [
      {"phrase": "关键短语", "meaning": "中文释义"}
    ],
    "grammarPoints": [
      {"point": "语法点名称", "explanation": "语法解析"}
    ],
    "vocabulary": [
      {"word": "重点词汇", "meaning": "中文释义"}
    ],
    "questions": [
      {
        "question": "题目内容",
        "options": ["选项A", "选项B", "选项C", "选项D"],
        "answer": 0,
        "explanation": "答案解析"
      }
    ]
  }
]
"""


def generate_cloze_questions(content: str) -> list[dict]:
    """调用 LLM 生成 10 道选词填空题"""
    # 截取足够的内容给 LLM
    truncated = content[:8000] if len(content) > 8000 else content
    
    messages = [
        {"role": "system", "content": CLOZE_SYSTEM_PROMPT},
        {"role": "user", "content": f"请根据以下英语文章内容，生成 10 道选词填空题：\n\n{truncated}"}
    ]
    
    response = chat_model.invoke(messages)
    text = response.content.strip()
    
    # 清理可能的 markdown 代码块标记
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
    
    questions = json.loads(text)
    return questions


def generate_reading_passages(content: str) -> list[dict]:
    """调用 LLM 生成 2 篇阅读理解"""
    truncated = content[:10000] if len(content) > 10000 else content
    
    messages = [
        {"role": "system", "content": READING_SYSTEM_PROMPT},
        {"role": "user", "content": f"请根据以下英语文章内容，生成 2 篇阅读理解（每篇 5 道选择题）：\n\n{truncated}"}
    ]
    
    response = chat_model.invoke(messages)
    text = response.content.strip()
    
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
    
    passages = json.loads(text)
    return passages


def build_cloze_json(questions: list[dict], book_name: str) -> dict:
    """将生成的题目组装成 English 兼容的 JSON"""
    book_id = "cloze-" + book_name.replace(" ", "-").lower()
    
    result = {
        "bookId": book_id,
        "bookName": f"选词填空 {book_name}",
        "type": "cloze",
        "questions": []
    }
    
    for i, q in enumerate(questions):
        result["questions"].append({
            "id": i + 1,
            "sentence": q["sentence"],
            "options": q["options"],
            "answer": q["answer"],
            "sentenceTranslation": q["sentenceTranslation"],
            "grammar": q["grammar"],
            "optionsExplanation": q["optionsExplanation"]
        })
    
    return result


def build_reading_json(passages: list[dict], book_name: str) -> dict:
    """将生成的篇章组装成 English 兼容的 JSON"""
    book_id = "reading-" + book_name.replace(" ", "-").lower()
    
    result = {
        "bookId": book_id,
        "bookName": f"阅读理解 {book_name}",
        "type": "reading",
        "passages": []
    }
    
    for i, p in enumerate(passages):
        questions = []
        for j, q in enumerate(p.get("questions", [])):
            questions.append({
                "id": j + 1,
                "question": q["question"],
                "options": q["options"],
                "answer": q["answer"],
                "explanation": q["explanation"]
            })
        
        result["passages"].append({
            "id": i + 1,
            "title": p["title"],
            "difficulty": p.get("difficulty", "easy"),
            "length": p.get("length", "medium"),
            "content": p["content"],
            "keyPhrases": p.get("keyPhrases", []),
            "grammarPoints": p.get("grammarPoints", []),
            "vocabulary": p.get("vocabulary", []),
            "questions": questions
        })
    
    return result


def process_file(
    filepath: str,
    output_dir: str = None,
    book_name: str = None,
    question_type: str = "auto"
) -> dict:
    """
    处理文件，生成题库 JSON
    
    Args:
        filepath: 输入文件路径 (txt/md/pdf)
        output_dir: 输出目录，默认输出到 Agent/output/
        book_name: 题库名称，默认用文件名
        question_type: "cloze" / "reading" / "auto"
    
    Returns:
        {"success": bool, "files": [...], "message": str}
    """
    try:
        # 加载文件内容
        content = load_file_content(filepath)
        if not content or len(content) < 100:
            return {"success": False, "message": "文件内容太短，无法生成题目（至少需要100个字符）"}
        
        # 确定题库名称
        if not book_name:
            base = os.path.splitext(os.path.basename(filepath))[0]
            book_name = base.replace("_", " ").replace("-", " ")
        
        # 确定输出目录
        if not output_dir:
            output_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output")
        cloze_dir = os.path.join(output_dir, "cloze")
        reading_dir = os.path.join(output_dir, "reading")
        os.makedirs(cloze_dir, exist_ok=True)
        os.makedirs(reading_dir, exist_ok=True)
        
        results = []
        
        # 判断题目类型
        if question_type in ("auto", "cloze"):
            print(f"[生成选词填空] 正在生成 10 道选词填空题...")
            questions = generate_cloze_questions(content)
            cloze_json = build_cloze_json(questions, book_name)
            
            cloze_path = os.path.join(cloze_dir, f"{cloze_json['bookId']}.json")
            with open(cloze_path, 'w', encoding='utf-8') as f:
                json.dump(cloze_json, f, ensure_ascii=False, indent=2)
            results.append({"type": "cloze", "path": cloze_path, "bookName": cloze_json["bookName"]})
            print(f"[完成] 选词填空已保存: {cloze_path}")
        
        if question_type in ("auto", "reading"):
            print(f"[生成阅读理解] 正在生成 2 篇阅读理解...")
            passages = generate_reading_passages(content)
            reading_json = build_reading_json(passages, book_name)
            
            reading_path = os.path.join(reading_dir, f"{reading_json['bookId']}.json")
            with open(reading_path, 'w', encoding='utf-8') as f:
                json.dump(reading_json, f, ensure_ascii=False, indent=2)
            results.append({"type": "reading", "path": reading_path, "bookName": reading_json["bookName"]})
            print(f"[完成] 阅读理解已保存: {reading_path}")
        
        return {
            "success": True,
            "files": results,
            "message": f"成功生成 {len(results)} 个题库"
        }
        
    except json.JSONDecodeError as e:
        return {"success": False, "message": f"AI 返回的内容无法解析为 JSON，请重试。错误: {e}"}
    except Exception as e:
        return {"success": False, "message": f"处理失败: {str(e)}"}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("用法: python question_generator.py <文件路径> [题库名称] [cloze|reading|auto]")
        print("示例: python question_generator.py article.pdf \"第一册\"")
        print("      python question_generator.py words.txt \"词汇练习\" cloze")
        sys.exit(1)
    
    filepath = sys.argv[1]
    book_name = sys.argv[2] if len(sys.argv) > 2 else None
    question_type = sys.argv[3] if len(sys.argv) > 3 else "auto"
    
    if not os.path.exists(filepath):
        print(f"错误: 文件不存在 - {filepath}")
        sys.exit(1)
    
    result = process_file(filepath, book_name=book_name, question_type=question_type)
    
    if result["success"]:
        print(f"\n✅ {result['message']}")
        for f in result["files"]:
            print(f"   - [{f['type']}] {f['bookName']} → {f['path']}")
    else:
        print(f"\n❌ {result['message']}")
        sys.exit(1)
