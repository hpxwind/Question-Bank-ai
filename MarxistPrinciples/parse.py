import json, re, os

def parse_file(filepath):
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    lines = content.split('\n')
    questions = []

    q_re = re.compile(r'^(\d+)\.\s*\((单选题|多选题|判断题|填空题)\)(.*)')

    starts = [i for i, line in enumerate(lines) if q_re.match(line.strip())]

    for idx, start in enumerate(starts):
        end = starts[idx + 1] if idx + 1 < len(starts) else len(lines)
        block = [l.rstrip() for l in lines[start:end]]

        m = q_re.match(block[0].strip())
        if not m:
            continue

        qnum = int(m.group(1))
        qtype_raw = m.group(2)
        qtext = (m.group(3) or '').strip()

        type_map = {'单选题': 'single', '多选题': 'multiple', '判断题': 'judge', '填空题': 'fill'}
        qtype = type_map.get(qtype_raw, 'single')

        options = []
        answer = None
        cur_opt = -1
        in_answer = False

        for i in range(1, len(block)):
            s = block[i].strip()

            if re.match(r'^[一二三四五]\.\s', s):
                continue
            if re.match(r'^\d+\.?\d*分$', s):
                continue
            if s == 'AI讲解':
                continue

            if '正确答案' in s:
                am = re.search(r'正确答案[:：]\s*([A-E]+)', s)
                if am:
                    answer = am.group(1)
                else:
                    am2 = re.search(r'正确答案[:：]\s*(对|错)', s)
                    if am2:
                        answer = am2.group(1)
                in_answer = True
                continue

            if s.startswith('我的答案') and '正确答案' not in s:
                in_answer = True
                continue

            if in_answer:
                fm = re.match(r'^\(\d+\)\s*([A-E]+)', s)
                if fm:
                    answer = fm.group(1)
                elif re.match(r'^[A-E]$', s):
                    answer = s
                continue

            # Try to parse options - handle multi-option lines
            parts = re.split(r'\s+(?=[A-E][\.\:：\u2460-\u24ff\u4e00-\u9fff])', s)

            parsed_opt = False
            for part in parts:
                part = part.strip()
                if not part:
                    continue

                om = re.match(r'^([A-E])[\.\:：]\s*(.*)', part)
                if not om:
                    om = re.match(r'^([A-E])([\u4e00-\u9fff\u2460-\u24ff].*)', part)

                if om:
                    label = om.group(1)
                    text = om.group(2).strip().rstrip(';').rstrip('。').rstrip('；')
                    options.append({'label': label, 'text': text})
                    cur_opt = len(options) - 1
                    parsed_opt = True

            if not parsed_opt:
                if not s:
                    continue
                if cur_opt >= 0:
                    options[cur_opt]['text'] += s.rstrip(';').rstrip('。').rstrip('；')
                else:
                    qtext += ' ' + s

        qtext = qtext.strip()

        if answer is not None:
            questions.append({
                'id': qnum,
                'type': qtype,
                'question': qtext,
                'options': options,
                'answer': answer
            })

    return questions


def main():
    base = os.path.dirname(os.path.abspath(__file__))
    qdir = os.path.join(base, '题目')
    data = {}

    for fname in sorted(os.listdir(qdir), key=lambda x: int(x) if x.isdigit() else x):
        fpath = os.path.join(qdir, fname)
        if os.path.isfile(fpath):
            qs = parse_file(fpath)
            data[fname] = qs
            print(f'{fname}: {len(qs)} questions')

    js = 'const QUESTIONS_DATA = ' + json.dumps(data, ensure_ascii=False, indent=2) + ';'
    out = os.path.join(base, 'data.js')
    with open(out, 'w', encoding='utf-8') as f:
        f.write(js)

    total = sum(len(v) for v in data.values())
    print(f'\nTotal: {len(data)} files, {total} questions')
    print(f'Output: {out}')


if __name__ == '__main__':
    main()
