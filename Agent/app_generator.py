"""
题库生成器 Web UI - 上传 txt/md/pdf 文件，自动生成选词填空 & 阅读理解题库
"""

import streamlit as st
import os
import sys
import json
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from question_generator import process_file, load_file_content

st.set_page_config(
    page_title="英语题库生成器",
    page_icon="📚",
    layout="wide"
)

st.title("📚 英语题库智能生成器")
st.markdown("上传英语文章（txt / md / pdf），AI 自动生成选词填空和阅读理解题库，格式兼容 English 题库系统。")

# 侧边栏配置
with st.sidebar:
    st.header("⚙️ 生成配置")
    question_type = st.radio(
        "题目类型",
        ["auto（自动生成全部）", "cloze（仅选词填空）", "reading（仅阅读理解）"],
        index=0
    )
    type_map = {
        "auto（自动生成全部）": "auto",
        "cloze（仅选词填空）": "cloze",
        "reading（仅阅读理解）": "reading"
    }
    
    st.divider()
    st.markdown("""
    ### 📋 格式说明
    - **选词填空**: 每次生成 10 道题
    - **阅读理解**: 每次生成 2 篇文章（每篇 5 道选择题）
    - 输出 JSON 可直接导入 English 题库系统
    
    ### 📁 支持的文件
    - `.txt` 纯文本
    - `.md` Markdown
    - `.pdf` PDF 文档
    """)

# 主区域
col1, col2 = st.columns([3, 2])

with col1:
    st.subheader("📤 上传文件")
    
    uploaded_files = st.file_uploader(
        "选择英语文章文件",
        type=["txt", "md", "pdf"],
        accept_multiple_files=True,
        help="支持 txt、md、pdf 格式"
    )
    
    if uploaded_files:
        for file in uploaded_files:
            book_name = st.text_input(
                f"题库名称（{file.name}）",
                value=os.path.splitext(file.name)[0].replace("_", " ").replace("-", " "),
                key=f"name_{file.name}"
            )
            
            if st.button(f"🚀 生成题库 - {file.name}", key=f"gen_{file.name}"):
                # 保存临时文件
                suffix = os.path.splitext(file.name)[1]
                with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                    tmp.write(file.getvalue())
                    tmp_path = tmp.name
                
                try:
                    with st.spinner(f"正在为 {file.name} 生成题库...（可能需要 30-60 秒）"):
                        result = process_file(
                            tmp_path,
                            book_name=book_name,
                            question_type=type_map[question_type]
                        )
                    
                    if result["success"]:
                        st.success(f"✅ {result['message']}")
                        
                        # 显示生成的文件
                        for f in result["files"]:
                            with open(f["path"], 'r', encoding='utf-8') as fp:
                                data = json.load(fp)
                            
                            with st.expander(f"📄 {f['bookName']} ({f['type']})", expanded=True):
                                st.json(data)
                                
                                # 下载按钮
                                st.download_button(
                                    label=f"⬇️ 下载 {f['bookName']}.json",
                                    data=json.dumps(data, ensure_ascii=False, indent=2),
                                    file_name=f"{os.path.basename(f['path'])}",
                                    mime="application/json",
                                    key=f"dl_{f['path']}"
                                )
                    else:
                        st.error(f"❌ {result['message']}")
                finally:
                    os.unlink(tmp_path)

with col2:
    st.subheader("📖 预览文件内容")
    
    if uploaded_files:
        selected_file = st.selectbox(
            "选择要预览的文件",
            [f.name for f in uploaded_files],
            key="preview_select"
        )
        
        if selected_file:
            for f in uploaded_files:
                if f.name == selected_file:
                    # 保存临时文件来预览
                    suffix = os.path.splitext(f.name)[1]
                    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                        tmp.write(f.getvalue())
                        tmp_path = tmp.name
                    
                    try:
                        content = load_file_content(tmp_path)
                        preview = content[:3000] if len(content) > 3000 else content
                        st.text_area(
                            "文件内容（前 3000 字符）",
                            value=preview,
                            height=400,
                            disabled=True
                        )
                        st.caption(f"文件总长度: {len(content)} 字符")
                    finally:
                        os.unlink(tmp_path)
                    break
    else:
        st.info("👈 请先上传文件")

# 底部说明
st.divider()
st.markdown("""
### 🔧 命令行使用

也可以直接使用命令行：

```bash
# 生成所有类型题目（自动）
python question_generator.py article.pdf "第一册"

# 仅生成选词填空
python question_generator.py words.txt "词汇练习" cloze

# 仅生成阅读理解
python question_generator.py passage.md "阅读练习" reading
```

输出文件保存在 `Agent/output/cloze/` 和 `Agent/output/reading/` 目录下。
""")
