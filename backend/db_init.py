import sqlite3
import json
import os
import re

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "procurement_simulator.db")
TXT_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "Untitled document.txt")

DISTRACTORS = {
    "J1": [
        "Договор купли-продажи между физическими лицами на сумму до 100 000 рублей.",
        "Любой гражданский договор, заключенный коммерческой организацией для извлечения прибыли."
    ],
    "J2": [
        "Закупка канцелярских товаров для нужд районной больницы.",
        "Поставка бензина для автопарка городской администрации."
    ],
    "J3": [
        "Для расчета налоговой ставки на прибыль поставщика.",
        "Для определения размера заработной платы контрактного управляющего."
    ],
    "J4": [
        "Закрытая база данных ФСБ для служебного пользования.",
        "Социальная сеть для общения контрактных управляющих."
    ],
    "J5": [
        "Приказом Минэкономразвития РФ № 505.",
        "Постановлением Государственной Думы РФ."
    ],
    "J6": [
        "Искать по фамилии руководителя контрактной службы заказчика.",
        "Пролистать вручную весь список закупщиков Смоленской области."
    ],
    "J7": [
        "С момента утверждения плана-графика руководителем.",
        "С момента направления приглашения конкретному поставщику."
    ],
    "J8": [
        "В снижении таможенных пошлин для товаров из США и Евросоюза.",
        "В монополизации рынка зарубежными IT-гигантами."
    ],
    "J9": [
        "Министерство финансов РФ (Минфин).",
        "Центральный Банк Российской Федерации."
    ],
    "J10": [
        "Если штат сотрудников организации превышает 500 человек.",
        "При закупках исключительно импортного медицинского оборудования."
    ],
    "J11": [
        "В публикации личных паспортных данных всех членов комиссии.",
        "В обязательной трансляции всех заседаний комиссии по телевидению."
    ],
    "J12": [
        "Любое общество с ограниченной ответственностью с госучастием.",
        "Индивидуальный предприниматель, выигравший тендер."
    ],
    "J13": [
        "Региональное отделение политической партии.",
        "Товарищество собственников жилья (ТСЖ)."
    ],
    "J14": [
        "Обязательное наличие ученой степени доктора наук.",
        "Среднее общее образование и водительское удостоверение."
    ],
    "J15": [
        "На сайте Министерства промышленности и торговли.",
        "В налоговом органе по месту жительства."
    ],
    "J16": [
        "Простой электронной подписью (код из СМС).",
        "Собственноручной подписью, отсканированной в формате JPG."
    ],
    "J17": [
        "Не менее 1 года со дня исполнения контракта.",
        "Постоянно, без ограничения срока."
    ],
    "J18": [
        "Свыше 10 миллионов рублей.",
        "Свыше 100 миллионов рублей."
    ],
    "J19": [
        "Земельный участок, выделенный под строительство объекта.",
        "Сумма штрафа за просрочку исполнения обязательств."
    ],
    "J20": [
        "В гарантированном распределении контрактов между всеми участниками рынка.",
        "В установлении максимальных барьеров для входа новых компаний."
    ],
    "J21": [
        "Акционерным обществам с иностранными инвестициями.",
        "Исключительно религиозным организациям."
    ],
    "J22": [
        "До 5 процентов.",
        "До 30 процентов."
    ],
    "J23": [
        "Не менее 15 процентов.",
        "Не менее 50 процентов."
    ],
    "J24": [
        "По любым административным правонарушениям.",
        "По преступлениям против общественной безопасности."
    ],
    "J25": [
        "Нет, если офшорная компания зарегистрирована на Кипре.",
        "Нет, никаких ограничений для офшоров в госзакупках нет."
    ],
    "J26": [
        "Обязательное наличие санкций Минфина США у руководителя компании.",
        "Требование использовать только зарубежное программное обеспечение."
    ],
    "J27": [
        "Указывать контактный телефон завода-изготовителя.",
        "Ограничивать закупку конкретным товарным знаком без возможности замены."
    ],
    "J28": [
        "Регулирование предельной численности сотрудников заказчика.",
        "Ограничение количества контрактов, заключаемых с одним поставщиком."
    ],
    "J29": [
        "Необходимость закупки канцелярских товаров.",
        "Штатное расписание контрактной службы заказчика."
    ],
    "J30": [
        "При любом годовом объеме закупок.",
        "Если СГОЗ превышает 500 миллионов рублей."
    ],
    "M1": [
        "Затратный метод.",
        "Тарифный метод."
    ],
    "M2": [
        "Договорные или партнерские отношения в бизнесе.",
        "Совместное проживание в одной коммунальной квартире."
    ],
    "M3": [
        "В течение 5 рабочих дней с даты окончания срока подачи.",
        "Не позднее 24 часов после окончания срока подачи."
    ],
    "M4": [
        "Если подана хотя бы одна заявка от отечественного производителя.",
        "Если все заявки содержат предложения исключительно импортных товаров."
    ],
    "M5": [
        "Вексель крупного государственного банка.",
        "Залог недвижимости или транспортных средств."
    ],
    "M11": [
        "Не ранее чем через 3 рабочих дня после протокола.",
        "Не ранее чем через 5 дней с даты протокола."
    ],
    "M12": [
        "Не менее 15 дней со дня публикации извещения.",
        "Не менее 3 рабочих дней со дня публикации."
    ],
    "M13": [
        "В любой момент до начала процедуры рассмотрения вторых частей.",
        "Не позднее чем за 5 рабочих дней до окончания подачи."
    ],
    "M14": [
        "До момента вскрытия конвертов с заявками.",
        "В течение всего срока проведения процедуры торгов."
    ],
    "M15": [
        "От 1% до 5% от НМЦК.",
        "Фиксированный размер 100 000 рублей."
    ],
    "S1": [
        "Если закупка проводится путем закрытого конкурса.",
        "Если НМЦК превышает 50 миллионов рублей."
    ],
    "S2": [
        "Немедленно с момента размещения решения в ЕИС.",
        "Через 3 рабочих дня после надлежащего уведомления."
    ],
    "S3": [
        "Любое нарушение порядка работы с независимыми гарантиями.",
        "Неправильный выбор кода по классификатору ОКПД2."
    ],
    "S4": [
        "Решение комиссии по повышению эффективности расходования средств.",
        "Отсутствие заявок на участие в повторно объявленном аукционе."
    ],
    "S5": [
        "Взыскать сумму обеспечения с банка в принудительном порядке.",
        "Расторгнуть контракт немедленно без дополнительных условий."
    ],
    "S11": [
        "В течение 10 дней после публикации итогового протокола.",
        "До момента подписания контракта победителем."
    ],
    "S12": [
        "В течение 30 календарных дней с момента подачи.",
        "В течение 10 рабочих дней с момента подачи."
    ],
    "S13": [
        "Контракт заключается с участником, занявшим второе место.",
        "Процедура закупки отменяется заказчиком в обязательном порядке."
    ],
    "S14": [
        "В размере 1% от суммы просроченного платежа за каждый день.",
        "В размере двойной ключевой ставки ЦБ РФ."
    ],
    "S15": [
        "В виде пени за каждый день просрочки выполнения этапа.",
        "По соглашению сторон на заседании приемочной комиссии."
    ]
}

def parse_txt():
    with open(TXT_PATH, 'r', encoding='utf-8') as f:
        content = f.read()
    
    blocks = re.split(r'________________+', content)
    tasks = []
    
    for block in blocks:
        block = block.strip()
        if not block:
            continue
        
        match_id = re.match(r'^\[([JMS])(\d+)\]\s+(.*)', block)
        if not match_id:
            continue
            
        grade_letter, num, title = match_id.groups()
        task_id = f"{grade_letter}{num}"
        
        lines = block.split('\n')
        fields = {}
        current_field = None
        current_val = []
        
        for line in lines[1:]:
            line_str = line.strip()
            if line_str.startswith('* '):
                if current_field:
                    fields[current_field] = '\n'.join(current_val).strip()
                match_field = re.match(r'^\*\s+([^:]+):\s*(.*)', line_str)
                if match_field:
                    current_field = match_field.group(1).strip()
                    current_val = [match_field.group(2).strip()]
                else:
                    current_val.append(line_str)
            else:
                if current_field:
                    current_val.append(line_str)
        
        if current_field:
            fields[current_field] = '\n'.join(current_val).strip()
            
        tasks.append({
            "id": task_id,
            "grade_letter": grade_letter,
            "number": int(num),
            "title": title.strip(),
            "fields": fields
        })
        
    return tasks

def init_db():
    print(f"Initializing database at: {DB_PATH}")
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("DROP TABLE IF EXISTS assignments")
    cursor.execute("DROP TABLE IF EXISTS results")
    cursor.execute("DROP TABLE IF EXISTS tasks")
    cursor.execute("DROP TABLE IF EXISTS cases")
    cursor.execute("DROP TABLE IF EXISTS users")

    cursor.execute("""
    CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT CHECK(role IN ('employee', 'manager')) NOT NULL,
        full_name TEXT NOT NULL,
        grade TEXT DEFAULT 'Bronze' CHECK(grade IN ('Bronze', 'Silver', 'Gold')),
        department TEXT
    )
    """)

    cursor.execute("""
    CREATE TABLE cases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        grade TEXT CHECK(grade IN ('Bronze', 'Silver', 'Gold')) NOT NULL,
        description TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        case_id INTEGER NOT NULL,
        step_number INTEGER NOT NULL,
        type TEXT CHECK(type IN (
            'theory', 'practice_gisp', 'practice_eis', 'practice_eis_notice', 
            'practice_etp_laptops', 'practice_fas', 'practice_minfin', 
            'practice_bi_analytics', 'practice_calculator', 'practice_audit', 'practice_dialogue'
        )) NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        correct_answer TEXT NOT NULL,
        hint TEXT NOT NULL,
        source_ref TEXT NOT NULL,
        FOREIGN KEY(case_id) REFERENCES cases(id)
    )
    """)

    cursor.execute("""
    CREATE TABLE results (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        case_id INTEGER NOT NULL,
        task_id INTEGER NOT NULL,
        selected_answer TEXT,
        is_correct BOOLEAN NOT NULL,
        hints_used INTEGER DEFAULT 0,
        time_spent INTEGER DEFAULT 0,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(user_id) REFERENCES users(id),
        FOREIGN KEY(case_id) REFERENCES cases(id),
        FOREIGN KEY(task_id) REFERENCES tasks(id)
    )
    """)

    cursor.execute("""
    CREATE TABLE assignments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        manager_id INTEGER NOT NULL,
        employee_id INTEGER NOT NULL,
        case_id INTEGER NOT NULL,
        assigned_date DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'assigned' CHECK(status IN ('assigned', 'in_progress', 'completed')),
        FOREIGN KEY(manager_id) REFERENCES users(id),
        FOREIGN KEY(employee_id) REFERENCES users(id),
        FOREIGN KEY(case_id) REFERENCES cases(id)
    )
    """)

    # Insert Users
    cursor.execute("""
    INSERT INTO users (username, password, role, full_name, grade, department) VALUES
    ('employee', 'employee123', 'employee', 'Иван Иванов', 'Bronze', 'Отдел закупок'),
    ('manager', 'manager123', 'manager', 'Алексей Петров', 'Gold', 'Администрация')
    """)

    # Insert Cases
    cursor.execute("""
    INSERT INTO cases (id, title, grade, description) VALUES
    (1, 'Теоретический минимум специалиста по закупкам', 'Bronze', 'Изучение структуры 44-ФЗ, общих положений и базовых регламентов контрактной системы.'),
    (2, 'Кейс №1: Обычная поставка офисного оборудования', 'Silver', 'Практика расчета НМЦК, составления ТЗ, проверки ГИСП и заключения цифрового контракта.'),
    (3, 'Кейс №2: Высокотехнологичные закупки и правовая защита', 'Gold', 'Сложные закупки: экспертиза, споры в ФАС, согласование чрезвычайных ситуаций в Минфине и BI-аналитика.')
    """)

    parsed_tasks = parse_txt()
    print(f"Parsed {len(parsed_tasks)} tasks from txt.")

    # Sort tasks to make sure step numbering is sequential J1..J30, M1..M15, S1..S15
    j_tasks = sorted([t for t in parsed_tasks if t["grade_letter"] == "J"], key=lambda x: x["number"])
    m_tasks = sorted([t for t in parsed_tasks if t["grade_letter"] == "M"], key=lambda x: x["number"])
    s_tasks = sorted([t for t in parsed_tasks if t["grade_letter"] == "S"], key=lambda x: x["number"])

    # Insert Case 1 (Junior / Bronze) -> J1 to J30
    for idx, t in enumerate(j_tasks, 1):
        fields = t["fields"]
        correct_ans = fields.get("Правильный ответ", "")
        dist = DISTRACTORS.get(t["id"], ["Вариант Б", "Вариант В"])
        options = [correct_ans] + dist
        
        content = {
            "text": fields.get("Методическое обоснование", "Практический разбор теоретических основ 44-ФЗ."),
            "question": fields.get("Формулировка", t["title"]),
            "options": options
        }
        
        cursor.execute("""
        INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
        VALUES (1, ?, 'theory', ?, ?, ?, ?, ?)
        """, (
            idx,
            t["title"],
            json.dumps(content, ensure_ascii=False),
            json.dumps({"correct": correct_ans}, ensure_ascii=False),
            fields.get("Методическое обоснование", "Посмотрите положения закона."),
            fields.get("Правовое основание", "44-ФЗ")
        ))

    # Insert Case 2 (Middle / Silver) -> M1 to M15 + complex steps
    for idx, t in enumerate(m_tasks, 1):
        fields = t["fields"]
        correct_ans = fields.get("Правильный ответ", "")
        hint_text = fields.get("Методическое обоснование", "Внимательно проверьте требования.")
        source_ref = fields.get("Правовое основание", "44-ФЗ")
        
        task_type = "theory"
        content_obj = {}
        correct_ans_obj = {}
        
        if t["id"] == "M6":
            task_type = "practice_calculator"
            content_obj = {
                "text": fields.get("Формулировка", "") + "\n\n**Исходные данные:**\n1. Предложение 1: 52 руб./литр\n2. Предложение 2: 55 руб./литр\n3. Предложение 3: 58 руб./литр\n\nНеобходимый объем закупки: 3 000 литров. Рассчитайте НМЦК методом сопоставимых рыночных цен.",
                "placeholder_method": "Выберите метод...",
                "placeholder_value": "Введите сумму НМЦК",
                "methods": ["Тарифный метод", "Метод сопоставимых рыночных цен (анализ рынка)", "Затратный метод"]
            }
            correct_ans_obj = {"method": "Метод сопоставимых рыночных цен (анализ рынка)", "value": 165000}
        elif t["id"] == "M7":
            task_type = "practice_audit"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "document_lines": [
                    "1. Объект закупки: Поставка бумаги офисной формата А4 для нужд Смоленской областной больницы.",
                    "2. Характеристики бумаги: белизна не менее 146%, плотность 80 г/м2.",
                    "3. Упаковочная коробка должна иметь золотое тиснение логотипа больницы.",
                    "4. Срок поставки: 10 рабочих дней с момента заключения контракта."
                ]
            }
            correct_ans_obj = {"line": "3. Упаковочная коробка должна иметь золотое тиснение логотипа больницы."}
        elif t["id"] == "M8":
            task_type = "practice_audit"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "document_lines": [
                    "Заявка №1: ООО ТекстильСмол. Номер реестровой записи ГИСП: РЗ-2024/909. Срок действия заключения: истек 01.06.2025.",
                    "Заявка №2: ООО МедПром. Номер реестровой записи ГИСП: РЗ-2025/112. Срок действия заключения: до 12.12.2027.",
                    "Заявка №3: ООО СмолХалат. Номер реестровой записи ГИСП: РЗ-2025/404. Срок действия заключения: до 15.08.2028."
                ]
            }
            correct_ans_obj = {"line": "Заявка №1: ООО ТекстильСмол. Номер реестровой записи ГИСП: РЗ-2024/909. Срок действия заключения: истек 01.06.2025."}
        elif t["id"] == "M9":
            task_type = "practice_audit"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "document_lines": [
                    "1. Председатель комиссии: Петров А.А. (не является родственником участников).",
                    "2. Член комиссии: Иванова О.В. (заместитель главного врача по экономике).",
                    "3. Генеральный директор ООО «СмолРесурс» Иванова С.В. является родной сестрой члена комиссии Ивановой О.В.",
                    "4. Протокол составлен без замечаний и подписан всеми присутствующими."
                ]
            }
            correct_ans_obj = {"line": "3. Генеральный директор ООО «СмолРесурс» Иванова С.В. является родной сестрой члена комиссии Ивановой О.В."}
        elif t["id"] == "M10":
            task_type = "practice_dialogue"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "options": [
                    "Согласиться на продление срока поставки без начисления пеней, так как задержка вызвана таможней.",
                    "Направить мотивированный отказ в изменении сроков контракта, указав на недопустимость изменения существенных условий по ч. 1 ст. 95 44-ФЗ, и начислять пени за каждый день просрочки.",
                    "Расторгнуть контракт немедленно в одностороннем порядке без предварительного уведомления."
                ]
            }
            correct_ans_obj = {"correct": "Направить мотивированный отказ в изменении сроков контракта, указав на недопустимость изменения существенных условий по ч. 1 ст. 95 44-ФЗ, и начислять пени за каждый день просрочки."}
        else:
            # Theory J/M/S
            dist = DISTRACTORS.get(t["id"], ["Неверный ответ 1", "Неверный ответ 2"])
            options = [correct_ans] + dist
            content_obj = {
                "text": fields.get("Методическое обоснование", "Проверка теоретических знаний контрактной системы."),
                "question": fields.get("Формулировка", t["title"]),
                "options": options
            }
            correct_ans_obj = {"correct": correct_ans}

        cursor.execute("""
        INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
        VALUES (2, ?, ?, ?, ?, ?, ?, ?)
        """, (
            idx,
            task_type,
            t["title"],
            json.dumps(content_obj, ensure_ascii=False),
            json.dumps(correct_ans_obj, ensure_ascii=False),
            hint_text,
            source_ref
        ))

    # Add Case 2 Silver complex cases:
    # Step 16: notice
    c2_notice_content = {
        "text": "Симуляция ЛК Заказчика в ЕИС. Пройдите три этапа: Публикация, Заключение, Исполнение цифрового контракта на поставку тетрадей (ОКПД2 17.23.13) на сумму 500 000 руб."
    }
    c2_notice_correct = {
        "okpd2": "17.23.13 (Тетради)",
        "nmcc": "500000",
        "confirm_sec": "50000",
        "delivery_term": "Не менее 10 рабочих дней с момента заключения контракта",
        "execution_files": ["Акт_приемки.pdf", "Платежка.pdf"]
    }
    cursor.execute("""
    INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
    VALUES (2, 16, 'practice_eis_notice', '🥈 Silver – Кейс №2 «Конструктор цифровых контрактов и извещений в ЕИС»', ?, ?, 'Заполните форму: НМЦК 500 000 руб, обеспечение 50 000 руб, ОКПД2 17.23.13. Загрузите банковскую гарантию, акт и платежку.', 'ст. 42, 94, 103 44-ФЗ')
    """, (json.dumps(c2_notice_content, ensure_ascii=False), json.dumps(c2_notice_correct, ensure_ascii=False)))

    # Step 17: signature
    c2_sig_content = {
        "text": "Симуляция ЛК Росэторг. Рассмотрите заявки на ноутбуки. Действует ПП РФ № 878. Проверьте записи ГИСП, отклоните китайскую заявку (Asus), допустите российские, сформируйте протокол и подпишите его электронной подписью директора."
    }
    c2_sig_correct = {
        "lap_1": "Допустить",
        "lap_2": "Допустить",
        "lap_3": "Отклонить",
        "correct_cert": "Иванов И.И. – директор"
    }
    cursor.execute("""
    INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
    VALUES (2, 17, 'practice_etp_laptops', '🥈 Silver – Кейс №3 «Подписание протокола ЭЦП на ЕЭТП»', ?, ?, 'Отклоните Asus (нет в ГИСП), допустите Гравитон и Аквариус. Нажмите «Сформировать протокол», выберите подпись Иванова И.И. и завершите подписание.', 'ст. 48 44-ФЗ, ПП РФ № 878')
    """, (json.dumps(c2_sig_content, ensure_ascii=False), json.dumps(c2_sig_correct, ensure_ascii=False)))


    # Insert Case 3 (Senior / Gold) -> S1 to S15 + complex steps
    for idx, t in enumerate(s_tasks, 1):
        fields = t["fields"]
        correct_ans = fields.get("Правильный ответ", "")
        hint_text = fields.get("Методическое обоснование", "Внимательно разберите конфликтную ситуацию.")
        source_ref = fields.get("Правовое основание", "44-ФЗ")
        
        task_type = "theory"
        content_obj = {}
        correct_ans_obj = {}
        
        if t["id"] == "S6":
            task_type = "practice_dialogue"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "options": [
                    "Принять аргументы поставщика о форс-мажоре на таможне и согласиться не включать его в РНП.",
                    "Поставщик не обращался в Торгово-промышленную палату за официальным заключением о форс-мажоре по данному контракту и не уведомил заказчика о форс-мажоре в установленный договором срок (3 дня).",
                    "Указать, что поставщик закупал комплектующие в недружественных странах, что является уголовным преступлением."
                ]
            }
            correct_ans_obj = {"correct": "Поставщик не обращался в Торгово-промышленную палату за официальным заключением о форс-мажоре по данному контракту и не уведомил заказчика о форс-мажоре в установленный договором срок (3 дня)."}
        elif t["id"] == "S7":
            task_type = "practice_audit"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "document_lines": [
                    "Анализируемые параметры электронного аукциона № 01312000001240001:",
                    "1. Способ определения поставщика: Электронный аукцион.",
                    "2. Заявки участников поданы с единого статического IP-адреса: 194.226.45.112 в течение 5 минут.",
                    "3. Снижение цены в ходе торгов составило 0.5% от НМЦК.",
                    "4. Участники зарегистрированы в разных регионах РФ."
                ]
            }
            correct_ans_obj = {"line": "2. Заявки участников поданы с единого статического IP-адреса: 194.226.45.112 в течение 5 минут."}
        elif t["id"] == "S8":
            task_type = "practice_dialogue"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "options": [
                    "Заключить контракт с единственным поставщиком на основании пункта 4 части 1 статьи 93 (малые закупки).",
                    "Заключить контракт с единственным поставщиком на основании пункта 9 части 1 статьи 93 Закона № 44-ФЗ (аварийные работы), предварительно составив акт МЧС о чрезвычайной ситуации.",
                    "Объявить электронный аукцион в сокращенные сроки (3 дня на подачу заявок)."
                ]
            }
            correct_ans_obj = {"correct": "Заключить контракт с единственным поставщиком на основании пункта 9 части 1 статьи 93 Закона № 44-ФЗ (аварийные работы), предварительно составив акт МЧС о чрезвычайной ситуации."}
        elif t["id"] == "S9":
            task_type = "practice_audit"
            content_obj = {
                "text": fields.get("Формулировка", ""),
                "document_lines": [
                    "1. Выявить скрытые недостатки и зафиксировать их двусторонним актом.",
                    "2. Направить подрядчику официальную претензию с требованием устранить дефекты за его счет в течение 10 дней.",
                    "3. В случае неявки подрядчика в течение 5 дней, списать сумму ущерба с его расчетного счета в банке напрямую без обращения в суд.",
                    "4. При отказе устранить недостатки — обратиться в суд с иском о взыскании убытков и направить информацию о неисполнении обязательств в реестр."
                ]
            }
            correct_ans_obj = {"line": "3. В случае неявки подрядчика в течение 5 дней, списать сумму ущерба с его расчетного счета в банке напрямую без обращения в суд."}
        elif t["id"] == "S10":
            task_type = "practice_calculator"
            content_obj = {
                "text": fields.get("Формулировка", "") + "\n\n**Исходные данные:**\n- Первоначальная стоимость строительного контракта: 200 000 000 рублей\n- Подтвержденное удорожание материалов: 11.5%\n- Рассчитайте сумму удорожания по Постановлению Правительства № 1315.",
                "placeholder_method": "Выберите метод...",
                "placeholder_value": "Введите сумму удорожания",
                "methods": ["Метод индексации (Постановление № 1315)", "Тарифный метод", "Сметный метод по ФГИС ЦС"]
            }
            correct_ans_obj = {"method": "Метод индексации (Постановление № 1315)", "value": 23000000}
        else:
            # Theory
            dist = DISTRACTORS.get(t["id"], ["Неверный ответ 1", "Неверный ответ 2"])
            options = [correct_ans] + dist
            content_obj = {
                "text": fields.get("Методическое обоснование", "Проверка теоретических знаний контрактной системы."),
                "question": fields.get("Формулировка", t["title"]),
                "options": options
            }
            correct_ans_obj = {"correct": correct_ans}

        cursor.execute("""
        INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
        VALUES (3, ?, ?, ?, ?, ?, ?, ?)
        """, (
            idx,
            task_type,
            t["title"],
            json.dumps(content_obj, ensure_ascii=False),
            json.dumps(correct_ans_obj, ensure_ascii=False),
            hint_text,
            source_ref
        ))

    # Add Case 3 Gold complex cases:
    # Step 16: Minfin appeal
    c3_minfin_content = {
        "text": "Симуляция ЛК взаимодействия с Минфином и Минпромторгом. Возникла аварийная ситуация: поломка оборудования котельной в зимний период. Требуется срочная закупка у единственного поставщика. Заполните обращение в Минфин РФ, выбрав законное основание и загрузив файл-доказательство."
    }
    c3_minfin_correct = {
        "basis": "п. 9 ч. 1 ст. 93 (Аварийная ситуация / форс-мажор)",
        "evidence_file": "Акт_аварии.pdf",
        "required_keywords": ["авария", "угроза жизни", "экстренно"]
    }
    cursor.execute("""
    INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
    VALUES (3, 16, 'practice_minfin', '🥇 Gold – Кейс №5 «Обращение в Минфин и Минпромторг»', ?, ?, 'Укажите правильное основание - п. 9 ч. 1 ст. 93, напишите обоснование со словами: авария, угроза жизни, экстренно. Прикрепите Акт_аварии.pdf.', 'ст. 93 ч. 1 п. 9, ст. 95 ч. 1 44-ФЗ')
    """, (json.dumps(c3_minfin_content, ensure_ascii=False), json.dumps(c3_minfin_correct, ensure_ascii=False)))

    # Step 17: BI analytics dashboard
    c3_bi_content = {
        "text": "Перед вами аналитическая BI-панель управления закупками ведомства. Проанализируйте три интерактивных графика (экономия бюджета, количество заявок по ОКПД2, доля СМП) и примите стратегическое решение."
    }
    c3_bi_correct = {
        "correct": "Нулевое снижение цены в группе ОКПД2 26.20 — признак картельного сговора",
        "required_keywords": ["картель", "сговор", "нулевое снижение"]
    }
    cursor.execute("""
    INSERT INTO tasks (case_id, step_number, type, title, content, correct_answer, hint, source_ref)
    VALUES (3, 17, 'practice_bi_analytics', '🥇 Gold – Кейс №6 «BI-дашборд управления закупками»', ?, ?, 'Выберите вариант с нулевым снижением по коду 26.20 и напишите обоснование с использованием слов: картель, сговор, нулевое снижение.', 'ст. 97 44-ФЗ, ст. 17 135-ФЗ')
    """, (json.dumps(c3_bi_content, ensure_ascii=False), json.dumps(c3_bi_correct, ensure_ascii=False)))

    conn.commit()
    conn.close()
    print("Database successfully re-initialized with all 60 tasks and complex steps.")

if __name__ == "__main__":
    init_db()
