from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import sqlite3
import json
import os
import re
import math
import zipfile
import xml.etree.ElementTree as ET
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Embedded Pure-Python Search Engine (TF-IDF with Stemming) ---
class SearchEngine:
    def __init__(self):
        self.documents = []  # list of dict: { 'text': ..., 'source': ... }
        self.idf = {}
        self.doc_vectors = []

    def tokenize(self, text):
        words = re.findall(r'[a-zA-Zа-яА-Я0-9]+', text.lower())
        return [self.stem(w) for w in words]

    def stem(self, w):
        if len(w) > 4:
            endings = ('ами', 'ями', 'ому', 'ему', 'ого', 'его', 'ое', 'ее', 'ая', 'яя', 'ых', 'их', 'ым', 'им', 'ом', 'ем', 'ам', 'ям', 'ов', 'ев', 'ей', 'а', 'е', 'и', 'о', 'у', 'ы', 'ь', 'я')
            for ending in endings:
                if w.endswith(ending):
                    return w[:-len(ending)]
        return w

    def add_document(self, text, source):
        # Split into paragraphs/meaningful blocks
        lines = [line.strip() for line in text.split('\n') if line.strip()]
        current_chunk = []
        current_len = 0
        for line in lines:
            current_chunk.append(line)
            current_len += len(line)
            if current_len > 400:
                self.documents.append({
                    'text': "\n".join(current_chunk),
                    'source': source
                })
                current_chunk = []
                current_len = 0
        if current_chunk:
            self.documents.append({
                'text': "\n".join(current_chunk),
                'source': source
            })

    def build_index(self):
        total_docs = len(self.documents)
        if total_docs == 0:
            return
        
        doc_counts = {}
        for doc in self.documents:
            words = set(self.tokenize(doc['text']))
            for w in words:
                doc_counts[w] = doc_counts.get(w, 0) + 1
                
        for w, count in doc_counts.items():
            self.idf[w] = math.log((1 + total_docs) / (1 + count)) + 1
            
        self.doc_vectors = []
        for doc in self.documents:
            words = self.tokenize(doc['text'])
            tf = {}
            for w in words:
                tf[w] = tf.get(w, 0) + 1
            
            vector = {}
            doc_len = len(words) if len(words) > 0 else 1
            for w, count in tf.items():
                vector[w] = (count / doc_len) * self.idf[w]
            
            sq_sum = sum(val**2 for val in vector.values())
            norm = math.sqrt(sq_sum) if sq_sum > 0 else 1.0
            
            self.doc_vectors.append({w: val / norm for w, val in vector.items()})

    def search(self, query, top_k=2):
        query_words = self.tokenize(query)
        if not query_words or not self.doc_vectors:
            return []
            
        q_tf = {}
        for w in query_words:
            q_tf[w] = q_tf.get(w, 0) + 1
            
        q_vec = {}
        for w, count in q_tf.items():
            if w in self.idf:
                q_vec[w] = (count / len(query_words)) * self.idf[w]
                
        q_sq_sum = sum(val**2 for val in q_vec.values())
        q_norm = math.sqrt(q_sq_sum) if q_sq_sum > 0 else 1.0
        q_vec_norm = {w: val / q_norm for w, val in q_vec.items()}
        
        results = []
        for idx, doc_vec in enumerate(self.doc_vectors):
            sim = 0.0
            for w, val in q_vec_norm.items():
                if w in doc_vec:
                    sim += val * doc_vec[w]
            if sim > 0:
                results.append((sim, self.documents[idx]))
                
        results.sort(key=lambda x: x[0], reverse=True)
        return results[:top_k]

def extract_docx_text(file_path):
    try:
        with zipfile.ZipFile(file_path) as z:
            xml_content = z.read('word/document.xml')
            root = ET.fromstring(xml_content)
            texts = []
            namespace = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
            for text_el in root.findall('.//w:t', namespace):
                if text_el.text:
                    texts.append(text_el.text)
            return "".join(texts)
    except Exception as e:
        print(f"Error reading docx {file_path}: {e}")
        return ""

# Initialize and load documents
search_engine = SearchEngine()

# 1. Load Untitled document.txt
root_dir = os.path.dirname(os.path.dirname(__file__))
txt_path = os.path.join(root_dir, "Untitled document.txt")
if os.path.exists(txt_path):
    with open(txt_path, "r", encoding="utf-8") as f:
        search_engine.add_document(f.read(), "База заданий (Кейсы и теория)")

# 2. Load data/ folder
data_dir = os.path.join(root_dir, "data")
if os.path.exists(data_dir):
    for filename in os.listdir(data_dir):
        file_path = os.path.join(data_dir, filename)
        if filename.endswith(".txt"):
            with open(file_path, "r", encoding="utf-8") as f:
                search_engine.add_document(f.read(), f"Документ: {filename}")
        elif filename.endswith(".docx"):
            text = extract_docx_text(file_path)
            if text:
                search_engine.add_document(text, f"Документ: {filename}")

search_engine.build_index()
print(f"Search engine initialized with {len(search_engine.documents)} document fragments.")

class BotQueryRequest(BaseModel):
    query: str


DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "procurement_simulator.db")
STATIC_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")

# Ensure static files directory exists
if not os.path.exists(STATIC_DIR):
    os.makedirs(STATIC_DIR)

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()

# Request schemas
class LoginRequest(BaseModel):
    username: str
    password: str

class SubmitAnswerRequest(BaseModel):
    user_id: int
    case_id: int
    task_id: int
    selected_answer: str # JSON string of user selection
    time_spent: int

class HintRequest(BaseModel):
    user_id: int
    case_id: int
    task_id: int

class AssignRequest(BaseModel):
    employee_id: int
    case_id: int
    manager_id: int

# Auth route
@app.post("/api/login")
def login(req: LoginRequest):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE username = ? AND password = ?", (req.username, req.password))
    user = cursor.fetchone()
    conn.close()
    if not user:
        raise HTTPException(status_code=401, detail="Неверное имя пользователя или пароль")
    return {
        "id": user["id"],
        "username": user["username"],
        "role": user["role"],
        "full_name": user["full_name"],
        "grade": user["grade"],
        "department": user["department"]
    }

# Cases route
@app.get("/api/cases")
def get_cases(user_id: int):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    # Get all cases
    cursor.execute("SELECT * FROM cases")
    cases = cursor.fetchall()
    
    results_list = []
    for c in cases:
        case_id = c["id"]
        # Get count of total tasks for this case
        cursor.execute("SELECT COUNT(*) as cnt FROM tasks WHERE case_id = ?", (case_id,))
        total_tasks = cursor.fetchone()["cnt"]
        
        # Get count of completed tasks by user
        cursor.execute("SELECT COUNT(DISTINCT task_id) as cnt FROM results WHERE user_id = ? AND case_id = ?", (user_id, case_id))
        completed_tasks = cursor.fetchone()["cnt"]
        
        # Get whether all are correct
        cursor.execute("SELECT COUNT(*) as cnt FROM results WHERE user_id = ? AND case_id = ? AND is_correct = 1", (user_id, case_id))
        correct_tasks = cursor.fetchone()["cnt"]
        
        # Get status from assignments
        cursor.execute("SELECT status FROM assignments WHERE employee_id = ? AND case_id = ?", (user_id, case_id))
        assign_row = cursor.fetchone()
        assigned_status = assign_row["status"] if assign_row else "available"
        
        # Update assignment status if completed
        if completed_tasks == total_tasks and total_tasks > 0 and assigned_status != "completed":
            cursor.execute("UPDATE assignments SET status = 'completed' WHERE employee_id = ? AND case_id = ?", (user_id, case_id))
            conn.commit()
            assigned_status = "completed"
            
        results_list.append({
            "id": case_id,
            "title": c["title"],
            "grade": c["grade"],
            "description": c["description"],
            "total_tasks": total_tasks,
            "completed_tasks": completed_tasks,
            "correct_tasks": correct_tasks,
            "status": assigned_status
        })
        
    conn.close()
    return results_list

# Tasks route
@app.get("/api/cases/{case_id}/tasks")
def get_case_tasks(case_id: int, user_id: int):
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM tasks WHERE case_id = ? ORDER BY step_number ASC", (case_id,))
    tasks = cursor.fetchall()
    
    tasks_list = []
    for t in tasks:
        # Load user's previous progress/result for this task if any
        cursor.execute("SELECT * FROM results WHERE user_id = ? AND task_id = ?", (user_id, t["id"]))
        res = cursor.fetchone()
        
        # Parse content JSON
        try:
            content_parsed = json.loads(t["content"])
        except:
            content_parsed = t["content"]
            
        tasks_list.append({
            "id": t["id"],
            "step_number": t["step_number"],
            "type": t["type"],
            "title": t["title"],
            "content": content_parsed,
            "hint": t["hint"],
            "source_ref": t["source_ref"],
            "user_result": {
                "selected_answer": json.loads(res["selected_answer"]) if (res and res["selected_answer"]) else None,
                "is_correct": bool(res["is_correct"]) if res else None,
                "hints_used": res["hints_used"] if res else 0,
                "time_spent": res["time_spent"] if res else 0
            } if res else None
        })
    conn.close()
    return tasks_list

# Submit answer API
@app.post("/api/tasks/submit")
def submit_answer(req: SubmitAnswerRequest):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    # Get the task details
    cursor.execute("SELECT * FROM tasks WHERE id = ?", (req.task_id,))
    task = cursor.fetchone()
    if not task:
        conn.close()
        raise HTTPException(status_code=404, detail="Задание не найдено")
        
    task_type = task[3] # type
    correct_ans_raw = task[6] # correct_answer
    
    user_ans = json.loads(req.selected_answer)
    correct_ans = json.loads(correct_ans_raw)
    
    is_correct = False
    feedback = ""
    
    # Perform validation based on task type
    if task_type == "theory":
        # Check simple multiple choice
        user_val = user_ans.get("correct")
        correct_val = correct_ans.get("correct")
        if user_val == correct_val:
            is_correct = True
            feedback = "✅ Верно! Отличные знания теории."
        else:
            is_correct = False
            feedback = f"❌ Неверно. Обратитесь к источнику: {task[8]}."
            
    elif task_type == "practice_gisp":
        # User answer has bid_1, bid_2, bid_3 with values "Допустить" or "Отклонить"
        # Compare with correct answer
        mismatches = []
        for bid, decision in correct_ans.items():
            if user_ans.get(bid) != decision:
                mismatches.append(bid)
        if not mismatches:
            is_correct = True
            feedback = "✅ Верно! Все заявки проверены правильно. +10 баллов"
        else:
            is_correct = False
            feedback = "❌ Ошибка в проверке реестра ГИСП. Проверьте сроки действия записей еще раз."
            
    elif task_type == "practice_eis":
        # Correct answer dictionary of brand, color, terms
        mismatches = []
        for field, correction in correct_ans.items():
            if user_ans.get(field) != correction:
                mismatches.append(field)
        if not mismatches:
            is_correct = True
            feedback = "✅ ТЗ успешно валидировано и исправлено! Нарушений ст. 33 нет. +10 баллов"
        else:
            is_correct = False
            feedback = "❌ В техническом задании все еще остаются нарушения требований статьи 33."
            
    elif task_type == "practice_etp":
        # user_ans has "action", "basis", "justification"
        correct_action = correct_ans.get("decision")
        correct_basis = correct_ans.get("basis")
        
        user_action = user_ans.get("action")
        user_basis = user_ans.get("basis")
        user_justification = user_ans.get("justification", "").lower()
        
        if user_action != correct_action:
            is_correct = False
            feedback = "❌ Неверно. Данную заявку необходимо отклонить из-за размытых характеристик."
        elif user_basis != correct_basis:
            is_correct = False
            feedback = "❌ Неверное правовое основание отклонения заявки."
        else:
            # Validate justification using synonym parser
            required_groups = correct_ans.get("required_keywords", [])
            missing_groups = 0
            for group in required_groups:
                matched = False
                for synonym in group:
                    if synonym.lower() in user_justification:
                        matched = True
                        break
                if not matched:
                    missing_groups += 1
            
            if missing_groups == 0:
                is_correct = True
                feedback = "✅ Заявка успешно отклонена! Обоснование составлено безупречно. +15 баллов"
            else:
                is_correct = False
                feedback = "❌ Ошибка в тексте обоснования. Укажите конкретные причины отклонения (нет конкретики, отсутствие показателей) и сошлитесь на статью 48."
                
    elif task_type == "practice_fas":
        # user_ans has "arguments" (list of strings) and "file" (string)
        correct_arguments = correct_ans.get("arguments", [])
        correct_file = correct_ans.get("file")
        
        user_args = user_ans.get("arguments", [])
        user_file = user_ans.get("file")
        
        # Check arguments (must contain both correct ones)
        args_ok = True
        for arg in correct_arguments:
            if arg not in user_args:
                args_ok = False
                
        # Check file
        file_ok = (user_file == correct_file)
        
        if args_ok and file_ok:
            is_correct = True
            feedback = "✅ Возражения заказчика подготовлены идеально! Угроза РНП нейтрализована. +20 баллов"
        elif not args_ok and not file_ok:
            is_correct = False
            feedback = "❌ Неверные аргументы и не прикреплен ключевой документ возражения."
        elif not args_ok:
            is_correct = False
            feedback = "❌ Возражение содержит неполные или ошибочные правовые аргументы заказчика."
        else:
            is_correct = False
            feedback = "❌ Не прикреплен файл переписки с доказательством отсутствия ТПП о форс-мажоре."

    elif task_type == "practice_calculator":
        user_method = user_ans.get("method")
        user_val = user_ans.get("value")
        
        correct_method = correct_ans.get("method")
        correct_val = correct_ans.get("value")
        
        try:
            user_val_num = float(user_val) if user_val is not None else 0.0
        except:
            user_val_num = 0.0
            
        try:
            correct_val_num = float(correct_val)
        except:
            correct_val_num = 0.0
            
        if user_method != correct_method:
            is_correct = False
            feedback = f"❌ Неверно выбран метод обоснования. Ожидается: {correct_method}."
        elif abs(user_val_num - correct_val_num) > 0.01:
            is_correct = False
            feedback = "❌ Неверно рассчитана сумма. Проверьте исходные данные и расчеты."
        else:
            is_correct = True
            feedback = "✅ Расчет выполнен абсолютно верно! +15 баллов"

    elif task_type == "practice_audit":
        user_line = user_ans.get("line")
        correct_line = correct_ans.get("line")
        
        if user_line == correct_line:
            is_correct = True
            feedback = "✅ Нарушение успешно обнаружено! Вы верно определили проблемную область. +15 баллов"
        else:
            is_correct = False
            feedback = "❌ Выбранная строка не содержит нарушений. Поищите в других пунктах документа."

    elif task_type == "practice_dialogue":
        user_choice = user_ans.get("correct")
        correct_choice = correct_ans.get("correct")
        
        if user_choice == correct_choice:
            is_correct = True
            feedback = "✅ Верный выбор! Решение полностью соответствует закону № 44-ФЗ. +15 баллов"
        else:
            is_correct = False
            feedback = "❌ Неверное решение. Данный алгоритм действий приведет к штрафу ФАС или нарушению сроков."

    elif task_type == "practice_eis_notice":
        user_okpd = user_ans.get("okpd2")
        user_nmcc = user_ans.get("nmcc")
        user_confirm = user_ans.get("confirm_sec")
        user_term = user_ans.get("delivery_term")
        user_files = user_ans.get("execution_files", [])
        
        correct_okpd = correct_ans.get("okpd2")
        correct_nmcc = correct_ans.get("nmcc")
        correct_confirm = correct_ans.get("confirm_sec")
        correct_term = correct_ans.get("delivery_term")
        correct_files = correct_ans.get("execution_files", [])
        
        if user_okpd != correct_okpd:
            is_correct = False
            feedback = "❌ Неверный код ОКПД2 для закупки тетрадей."
        elif str(user_nmcc) != str(correct_nmcc):
            is_correct = False
            feedback = "❌ Укажите верную НМЦК (500 000 руб.)."
        elif str(user_confirm) != str(correct_confirm):
            is_correct = False
            feedback = "❌ Неверно введена сумма подтверждения обеспечения (10% от НМЦК)."
        elif user_term != correct_term:
            is_correct = False
            feedback = "❌ Неверные сроки поставки. Срок должен быть разумным (не менее 10 рабочих дней)."
        elif not all(f in user_files for f in correct_files):
            is_correct = False
            feedback = "❌ Не все файлы этапа исполнения прикреплены (требуются Акт и Платежка)."
        else:
            is_correct = True
            feedback = "✅ Извещение и цифровой контракт успешно опубликованы и исполнены в ЕИС! +20 баллов"

    elif task_type == "practice_etp_laptops":
        mismatches = []
        for key in ["lap_1", "lap_2", "lap_3", "correct_cert"]:
            if user_ans.get(key) != correct_ans.get(key):
                mismatches.append(key)
        if not mismatches:
            is_correct = True
            feedback = "✅ Протокол успешно подписан ЭЦП Иванова И.И. Запись занесена в лог. +20 баллов"
        else:
            is_correct = False
            if "correct_cert" in mismatches:
                feedback = "❌ Выбран неверный сертификат для подписания итогового протокола."
            else:
                feedback = "❌ Ошибка в решениях по заявкам участников. Помните: Asus импортный (нет ГИСП)."

    elif task_type == "practice_minfin":
        user_basis = user_ans.get("basis")
        user_just = user_ans.get("justification", "").lower()
        user_file = user_ans.get("evidence_file")
        
        correct_basis = correct_ans.get("basis")
        correct_file = correct_ans.get("evidence_file")
        req_keywords = correct_ans.get("required_keywords", [])
        
        missing = [kw for kw in req_keywords if kw not in user_just]
        
        if user_basis != correct_basis:
            is_correct = False
            feedback = "❌ Выбрано неверное правовое основание закупки по ст. 93."
        elif user_file != correct_file:
            is_correct = False
            feedback = f"❌ Не прикреплен файл-доказательство ({correct_file})."
        elif missing:
            is_correct = False
            feedback = "❌ Обоснование не содержит ключевых слов, подтверждающих экстренность ситуации (авария, угроза жизни, экстренно)."
        else:
            is_correct = True
            feedback = "✅ Обращение в Минфин РФ согласовано! Регистрационный номер запроса: RU-87391-2026. +20 баллов"

    elif task_type == "practice_bi_analytics":
        user_choice = user_ans.get("correct")
        user_just = user_ans.get("justification", "").lower()
        
        correct_choice = correct_ans.get("correct")
        req_keywords = correct_ans.get("required_keywords", [])
        
        missing = [kw for kw in req_keywords if kw not in user_just]
        
        if user_choice != correct_choice:
            is_correct = False
            feedback = "❌ Выбран неверный стратегический вывод. Проанализируйте график снижения цены по коду 26.20 еще раз."
        elif missing:
            is_correct = False
            feedback = "❌ В обосновании отсутствуют ключевые термины (картель, сговор, нулевое снижение)."
        else:
            is_correct = True
            feedback = "✅ Проблема успешно выявлена! Сведения о картельном сговоре направлены в УФАС. +20 баллов"
            
    # Check if a result already exists to update it
    cursor.execute("SELECT * FROM results WHERE user_id = ? AND task_id = ?", (req.user_id, req.task_id))
    existing = cursor.fetchone()
    
    if existing:
        cursor.execute("""
        UPDATE results 
        SET selected_answer = ?, is_correct = ?, time_spent = time_spent + ?
        WHERE user_id = ? AND task_id = ?
        """, (req.selected_answer, 1 if is_correct else 0, req.time_spent, req.user_id, req.task_id))
    else:
        cursor.execute("""
        INSERT INTO results (user_id, case_id, task_id, selected_answer, is_correct, hints_used, time_spent)
        VALUES (?, ?, ?, ?, ?, 0, ?)
        """, (req.user_id, req.case_id, req.task_id, req.selected_answer, 1 if is_correct else 0, req.time_spent))
        
    # Check if case is completed and update grade dynamically if score is 100%
    # Get all tasks for this case
    cursor.execute("SELECT COUNT(*) FROM tasks WHERE case_id = ?", (req.case_id,))
    total_case_tasks = cursor.fetchone()[0]
    
    # Get correct tasks for this case
    cursor.execute("SELECT COUNT(*) FROM results WHERE user_id = ? AND case_id = ? AND is_correct = 1", (req.user_id, req.case_id))
    correct_case_tasks = cursor.fetchone()[0]
    
    user_grade_updated = False
    new_grade = "Bronze"
    if total_case_tasks == correct_case_tasks and total_case_tasks > 0:
        # Determine new grade
        if req.case_id == 1:
            new_grade = "Bronze"
        elif req.case_id == 2:
            new_grade = "Silver"
            # Update user grade in DB
            cursor.execute("UPDATE users SET grade = 'Silver' WHERE id = ? AND grade = 'Bronze'", (req.user_id,))
            user_grade_updated = True
        elif req.case_id == 3:
            new_grade = "Gold"
            cursor.execute("UPDATE users SET grade = 'Gold' WHERE id = ? AND grade IN ('Bronze', 'Silver')", (req.user_id,))
            user_grade_updated = True
            
    conn.commit()
    
    # Retrieve updated user profile
    cursor.execute("SELECT grade FROM users WHERE id = ?", (req.user_id,))
    current_grade = cursor.fetchone()[0]
    
    conn.close()
    
    return {
        "is_correct": is_correct,
        "feedback": feedback,
        "current_grade": current_grade,
        "grade_updated": user_grade_updated
    }

# Hint increment route
@app.post("/api/tasks/hint")
def increment_hint(req: HintRequest):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM results WHERE user_id = ? AND task_id = ?", (req.user_id, req.task_id))
    existing = cursor.fetchone()
    
    if existing:
        cursor.execute("UPDATE results SET hints_used = hints_used + 1 WHERE user_id = ? AND task_id = ?", (req.user_id, req.task_id))
    else:
        cursor.execute("""
        INSERT INTO results (user_id, case_id, task_id, selected_answer, is_correct, hints_used, time_spent)
        VALUES (?, ?, ?, NULL, 0, 1, 0)
        """, (req.user_id, req.case_id, req.task_id))
        
    conn.commit()
    conn.close()
    return {"status": "success"}

@app.post("/api/bot/ask")
def bot_ask(req: BotQueryRequest):
    results = search_engine.search(req.query, top_k=2)
    if not results:
        return {
            "answer": "К сожалению, в базе знаний не найдено точных совпадений по вашему запросу. Пожалуйста, попробуйте переформулировать ваш вопрос.",
            "source": "База знаний (44-ФЗ)"
        }
    # Return the first match
    sim, doc = results[0]
    return {
        "answer": doc['text'],
        "source": doc['source']
    }

# Manager endpoints
@app.get("/api/manager/employees")
def get_employees():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM users WHERE role = 'employee'")
    employees = cursor.fetchall()
    
    # Get total tasks count across all cases
    cursor.execute("SELECT COUNT(*) FROM tasks")
    total_system_tasks = cursor.fetchone()[0]
    
    emp_stats = []
    for emp in employees:
        emp_id = emp["id"]
        
        # Calculate correct answers
        cursor.execute("SELECT COUNT(*) FROM results WHERE user_id = ? AND is_correct = 1", (emp_id,))
        correct_count = cursor.fetchone()[0]
        
        # Calculate progress percentage
        progress = round((correct_count / total_system_tasks) * 100) if total_system_tasks > 0 else 0
        
        # Calculate total hints used
        cursor.execute("SELECT SUM(hints_used) FROM results WHERE user_id = ?", (emp_id,))
        hints_used = cursor.fetchone()[0] or 0
        
        # Calculate total time spent
        cursor.execute("SELECT SUM(time_spent) FROM results WHERE user_id = ?", (emp_id,))
        time_spent = cursor.fetchone()[0] or 0
        
        # Calculate Autonomy Index: Correct% - (Hints_Used * 5)
        # Correct% here is relative to tasks attempted or total system tasks. Let's do (correct_count/total_system_tasks)*100
        correct_pct = (correct_count / total_system_tasks) * 100 if total_system_tasks > 0 else 0
        autonomy = correct_pct - (hints_used * 5)
        autonomy = max(0.0, min(100.0, autonomy))
        
        # Determine top error types
        cursor.execute("""
            SELECT t.source_ref, COUNT(*) as cnt 
            FROM results r
            JOIN tasks t ON r.task_id = t.id
            WHERE r.user_id = ? AND r.is_correct = 0
            GROUP BY t.source_ref
            ORDER BY cnt DESC
            LIMIT 3
        """, (emp_id,))
        errors = cursor.fetchall()
        error_logs = [{"source": e["source_ref"], "count": e["cnt"]} for e in errors]
        
        emp_stats.append({
            "id": emp_id,
            "full_name": emp["full_name"],
            "grade": emp["grade"],
            "department": emp["department"],
            "progress": progress,
            "correct_count": correct_count,
            "total_tasks": total_system_tasks,
            "hints_used": hints_used,
            "time_spent": time_spent,
            "autonomy_index": round(autonomy),
            "error_logs": error_logs
        })
        
    conn.close()
    return emp_stats

@app.post("/api/manager/assign")
def assign_case(req: AssignRequest):
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    # Check if already assigned
    cursor.execute("SELECT * FROM assignments WHERE employee_id = ? AND case_id = ?", (req.employee_id, req.case_id))
    existing = cursor.fetchone()
    if existing:
        conn.close()
        return {"status": "already_assigned"}
        
    cursor.execute("""
    INSERT INTO assignments (manager_id, employee_id, case_id, status)
    VALUES (?, ?, ?, 'assigned')
    """, (req.manager_id, req.employee_id, req.case_id))
    conn.commit()
    conn.close()
    return {"status": "success"}

# Serve Frontend static assets
@app.get("/")
def serve_index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))

app.mount("/", StaticFiles(directory=STATIC_DIR), name="static")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
