// Application State
const state = {
    user: null,
    currentCaseId: null,
    tasks: [],
    currentTaskIndex: 0,
    taskLoadTime: null,
    timerInterval: null
};

// API Helpers
async function apiPost(url, body) {
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'API Error');
        }
        return await response.json();
    } catch (error) {
        showToast(error.message, 'error');
        throw error;
    }
}

async function apiGet(url) {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            const err = await response.json();
            throw new Error(err.detail || 'API Error');
        }
        return await response.json();
    } catch (error) {
        showToast(error.message, 'error');
        throw error;
    }
}

// Toast Notifications
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '❌';
    if (type === 'warning') icon = '⚠️';

    toast.innerHTML = `<span>${icon}</span><div>${message}</div>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'slideIn 0.3s reverse';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// Router & View Toggle
function navigateTo(hash) {
    window.location.hash = hash;
}

function handleRoute() {
    const hash = window.location.hash || '#/login';

    // Check session
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
        state.user = JSON.parse(storedUser);
        document.getElementById('app-navbar').style.display = 'flex';
        document.getElementById('nav-user-name').innerText = state.user.full_name;
        document.getElementById('nav-user-avatar').innerText = state.user.full_name.charAt(0);

        // Grade badge
        const badge = document.getElementById('nav-user-grade');
        badge.className = `badge badge-${state.user.grade.toLowerCase()}`;
        badge.innerText = state.user.grade;
    } else {
        state.user = null;
        document.getElementById('app-navbar').style.display = 'none';
        if (hash !== '#/login') {
            window.location.hash = '#/login';
            return;
        }
    }

    // Hide all views
    document.getElementById('view-login').style.display = 'none';
    document.getElementById('view-dashboard').style.display = 'none';
    document.getElementById('view-simulator').style.display = 'none';
    document.getElementById('view-manager').style.display = 'none';
    document.getElementById('nav-trust-level').style.display = 'none';

    if (hash === '#/login') {
        document.getElementById('view-login').style.display = 'flex';
    } else if (hash === '#/dashboard') {
        document.getElementById('view-dashboard').style.display = 'block';
        loadDashboard();
    } else if (hash.startsWith('#/case/')) {
        const parts = hash.split('/');
        state.currentCaseId = parseInt(parts[2]);
        document.getElementById('view-simulator').style.display = 'grid';
        loadSimulator();
    } else if (hash === '#/manager') {
        if (state.user && state.user.role === 'manager') {
            document.getElementById('view-manager').style.display = 'block';
            loadManagerDashboard();
        } else {
            showToast('Доступ запрещен', 'error');
            navigateTo('#/dashboard');
        }
    }
}

// Login Controller
document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    try {
        const user = await apiPost('/api/login', { username, password });
        localStorage.setItem('currentUser', JSON.stringify(user));
        state.user = user;
        showToast(`Добро пожаловать, ${user.full_name}!`, 'success');
        if (user.role === 'manager') {
            navigateTo('#/manager');
        } else {
            navigateTo('#/dashboard');
        }
    } catch (e) {
        // Error already toast-notified
    }
});

document.getElementById('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('currentUser');
    state.user = null;
    navigateTo('#/login');
});

// Employee Dashboard Controller
async function loadDashboard() {
    if (!state.user) return;
    const cases = await apiGet(`/api/cases?user_id=${state.user.id}`);
    const grid = document.getElementById('cases-list');
    grid.innerHTML = '';

    let totalCorrect = 0;
    let totalTasks = 0;
    let totalHints = 0;

    cases.forEach(c => {
        const card = document.createElement('div');
        card.className = 'glass-panel case-card';

        const isLocked = c.grade === 'Silver' && state.user.grade === 'Bronze' && c.status !== 'assigned';
        const isGoldLocked = c.grade === 'Gold' && state.user.grade !== 'Gold' && c.status !== 'assigned';
        const disabled = isLocked || isGoldLocked;

        let gradeBadge = `<span class="badge badge-${c.grade.toLowerCase()}">${c.grade}</span>`;

        let statusBadge = '';
        if (c.status === 'assigned') {
            statusBadge = `<span class="badge" style="background: rgba(236, 64, 122, 0.2); color: var(--primary); border: 1px solid var(--primary);">Назначен</span>`;
        } else if (c.status === 'completed') {
            statusBadge = `<span class="badge" style="background: rgba(0, 230, 118, 0.2); color: var(--success); border: 1px solid var(--success);">Сдан</span>`;
        }

        totalCorrect += c.correct_tasks;
        totalTasks += c.total_tasks;

        card.innerHTML = `
            <div class="case-grade">
                ${gradeBadge}
                ${statusBadge}
            </div>
            <h3 style="font-size: 18px; font-weight: 600; margin-bottom: 10px; color: ${disabled ? 'var(--text-muted)' : '#fff'}">${c.title}</h3>
            <p class="case-desc">${c.description}</p>
            <div class="case-stats">
                <span>Прогресс: <strong>${c.completed_tasks}/${c.total_tasks}</strong></span>
                <span>Успешно: <strong style="color: var(--success);">${c.correct_tasks}</strong></span>
            </div>
            <button class="btn" ${disabled ? 'disabled' : ''} onclick="navigateTo('#/case/${c.id}')" style="${disabled ? 'background: rgba(255,255,255,0.05); color: var(--text-muted); cursor: not-allowed; box-shadow: none;' : ''}">
                ${disabled ? '🔐 Заблокировано' : (c.completed_tasks > 0 ? 'Продолжить' : 'Начать')}
            </button>
        `;
        grid.appendChild(card);
    });

    // Query stats for autonomy index calculation
    const empStats = await apiGet('/api/manager/employees');
    const me = empStats.find(e => e.id === state.user.id);
    if (me) {
        document.getElementById('trust-percentage').innerText = `${me.autonomy_index}%`;
        const navTrust = document.getElementById('nav-trust-level');
        navTrust.innerText = `Уровень доверия: ${me.autonomy_index}%`;
        navTrust.style.display = 'inline-flex';

        // Color based on trust level
        if (me.autonomy_index >= 80) navTrust.className = 'badge badge-gold';
        else if (me.autonomy_index >= 50) navTrust.className = 'badge badge-silver';
        else navTrust.className = 'badge badge-bronze';
    }
}

// Simulator Controller
async function loadSimulator() {
    state.tasks = await apiGet(`/api/cases/${state.currentCaseId}/tasks?user_id=${state.user.id}`);
    if (state.tasks.length === 0) {
        showToast('Кейс пуст или не найден', 'error');
        navigateTo('#/dashboard');
        return;
    }

    // Choose step to show (first uncompleted or step 0)
    let startIndex = state.tasks.findIndex(t => !t.user_result || !t.user_result.is_correct);
    if (startIndex === -1) startIndex = 0; // all done, show step 1

    state.currentTaskIndex = startIndex;
    renderStepsMenu();
    loadStep(state.currentTaskIndex);
}

function renderStepsMenu() {
    const list = document.getElementById('simulator-steps');
    list.innerHTML = '';

    state.tasks.forEach((t, index) => {
        const item = document.createElement('div');
        const isActive = index === state.currentTaskIndex;
        const isDone = t.user_result && t.user_result.is_correct;

        item.className = `step-item ${isActive ? 'active' : ''} ${isDone ? 'completed' : ''}`;

        let icon = '⭕';
        if (isDone) icon = '✅';
        else if (t.user_result && !t.user_result.is_correct) icon = '❌';

        item.innerHTML = `<span class="step-icon">${icon}</span> <span>Шаг ${t.step_number}: ${t.title}</span>`;
        item.onclick = () => {
            state.currentTaskIndex = index;
            renderStepsMenu();
            loadStep(index);
        };
        list.appendChild(item);
    });
}

function loadStep(index) {
    const task = state.tasks[index];
    state.taskLoadTime = Date.now();

    // Reset sidebars hint metrics
    const hintsCount = task.user_result ? task.user_result.hints_used : 0;
    updateAutonomyGauge(hintsCount);

    const hintPanelText = document.getElementById('hint-panel-text');
    const revealBtn = document.getElementById('btn-reveal-hint');

    if (hintsCount > 0) {
        hintPanelText.innerText = task.hint;
        revealBtn.style.display = 'none';
    } else {
        hintPanelText.innerHTML = `Нажмите кнопку ниже, чтобы открыть подсказку по текущему заданию. Использование подсказок снижает ваш индекс автономности.`;
        revealBtn.style.display = 'block';
    }

    // Set Window Titles & Colors depending on task type
    let appTitle = "Росэторг – Университет";
    let appIcon = "🎓";
    let headerBg = "rgba(10, 5, 25, 0.8)";
    
    if (task.type === 'practice_eis' || task.type === 'practice_eis_notice') {
        appTitle = "Единая Информационная Система (ЕИС Закупки)";
        appIcon = "🏛️";
        headerBg = "#1565c0"; // EIS Blue
    } else if (task.type === 'practice_gisp') {
        appTitle = "Минпромторг — Реестр ГИСП";
        appIcon = "🏭";
        headerBg = "#2e7d32"; // GISP Green
    } else if (task.type === 'practice_etp' || task.type === 'practice_etp_laptops') {
        appTitle = "Электронная Площадка Росэторг (АО ЕЭТП)";
        appIcon = "💻";
        headerBg = "#c62828"; // ETP Red
    } else if (task.type === 'practice_fas') {
        appTitle = "ФАС России — Портал подачи возражений";
        appIcon = "⚖️";
        headerBg = "#0277bd"; // FAS Blue
    } else if (task.type === 'practice_minfin') {
        appTitle = "Министерство финансов РФ — ГИС АСУБ";
        appIcon = "✉️";
        headerBg = "#37474f"; // Minfin Grey
    } else if (task.type === 'practice_bi_analytics') {
        appTitle = "Аналитическая BI-панель ведомства";
        appIcon = "📊";
        headerBg = "#1a237e"; // BI Indigo
    } else if (task.type === 'practice_calculator') {
        appTitle = "Калькулятор Обоснования НМЦК (ст. 22)";
        appIcon = "🧮";
        headerBg = "#4a148c"; // Purple
    } else if (task.type === 'practice_audit') {
        appTitle = "Контрактный Аудитор — Проверка Документов";
        appIcon = "🔍";
        headerBg = "#4a148c"; // Purple
    } else if (task.type === 'practice_dialogue') {
        appTitle = "Мессенджер Росэторг — Переписка";
        appIcon = "💬";
        headerBg = "#37474f";
    } else {
        appTitle = "Университет Росэторг — Тестирование";
        appIcon = "📝";
        headerBg = "rgba(10, 5, 25, 0.8)";
    }

    // Update window header & shortcut text
    const winTitleEl = document.getElementById('window-main-title');
    winTitleEl.innerText = `${appIcon} ${appTitle}`;
    document.getElementById('window-main-header').style.background = headerBg;
    
    // Update main shortcut icon and text
    document.getElementById('shortcut-main-icon').innerText = appIcon;
    document.getElementById('shortcut-main-text').innerText = appTitle.split(" ")[0];

    // Update details in simulator window
    document.getElementById('task-detail-title').innerText = task.title;
    document.getElementById('task-detail-step').innerText = `Кейс: ${state.currentCaseId} / Шаг ${task.step_number}`;
    document.getElementById('task-detail-ref').innerText = `📖 ${task.source_ref}`;
    document.getElementById('task-detail-text').innerText = task.content.text;

    // Reset feedback & next buttons
    document.getElementById('feedback-panel').style.display = 'none';
    document.getElementById('btn-next-step').style.display = 'none';
    document.getElementById('btn-submit-task').style.display = 'block';

    // Auto preload legal reference inside Consultant+ window
    autoPreloadConsultant(task.source_ref);

    // Focus main window
    focusWindow('window-main');

    // Clock update
    const timeStr = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('taskbar-clock').innerText = timeStr;

    // Render step-specific widgets
    renderWidget(task);

    // Connect buttons
    document.getElementById('btn-submit-task').onclick = () => submitCurrentTask();

    document.getElementById('btn-next-step').onclick = () => {
        if (state.currentTaskIndex < state.tasks.length - 1) {
            state.currentTaskIndex++;
            renderStepsMenu();
            loadStep(state.currentTaskIndex);
        } else {
            showToast('Кейс успешно завершен!', 'success');
            navigateTo('#/dashboard');
        }
    };
}

function updateAutonomyGauge(hintsCount) {
    const autonomy = Math.max(0, 100 - (hintsCount * 5));
    document.getElementById('step-hints-count').innerText = hintsCount;
    document.getElementById('step-autonomy-pct').innerText = `${autonomy}%`;
    document.getElementById('step-autonomy-bar').style.width = `${autonomy}%`;
}

// Reveal hint event
document.getElementById('btn-reveal-hint').onclick = async () => {
    const task = state.tasks[state.currentTaskIndex];

    // Call server to increment count
    await apiPost('/api/tasks/hint', {
        user_id: state.user.id,
        case_id: state.currentCaseId,
        task_id: task.id
    });

    // Update local task state
    if (!task.user_result) {
        task.user_result = { selected_answer: null, is_correct: false, hints_used: 0, time_spent: 0 };
    }
    task.user_result.hints_used++;

    updateAutonomyGauge(task.user_result.hints_used);
    document.getElementById('hint-panel-text').innerText = task.hint;
    document.getElementById('btn-reveal-hint').style.display = 'none';
    showToast('Подсказка открыта. Уровень автономности снижен.', 'warning');
};

// Render Simulator Widgets
function renderWidget(task) {
    const container = document.getElementById('widget-container');
    container.innerHTML = '';

    const draftKey = `simulator_draft_${task.id}`;
    const savedDraft = localStorage.getItem(draftKey);
    const draftData = savedDraft ? JSON.parse(savedDraft) : null;
    const prevAnswer = (task.user_result && task.user_result.selected_answer) ? task.user_result.selected_answer : draftData;

    if (task.type === 'theory') {
        const questionBox = document.createElement('div');
        questionBox.className = 'glass-panel';
        questionBox.style.padding = '25px';

        questionBox.innerHTML = `
            <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 20px;">${task.content.question}</h3>
            <div style="display: flex; flex-direction: column; gap: 15px;">
                ${task.content.options.map((opt, i) => {
            const isChecked = prevAnswer && prevAnswer.correct === opt;
            return `
                        <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                            <input type="radio" name="theory-quiz" value="${opt}" ${isChecked ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary);">
                            <span>${opt}</span>
                        </label>
                    `;
        }).join('')}
            </div>
        `;
        questionBox.addEventListener('change', () => {
            const selected = questionBox.querySelector('input[name="theory-quiz"]:checked').value;
            localStorage.setItem(draftKey, JSON.stringify({ correct: selected }));
        });
        container.appendChild(questionBox);

    } else if (task.type === 'practice_gisp') {
        const box = document.createElement('div');
        box.className = 'glass-panel';
        box.style.padding = '25px';

        box.innerHTML = `
            <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 15px;">Реестр промышленной продукции ГИСП (Минпромторга)</h3>
            <table class="gisp-table">
                <thead>
                    <tr>
                        <th>Производитель и Товар</th>
                        <th>Страна</th>
                        <th>Номер записи в ГИСП</th>
                        <th>Статус в реестре ГИСП</th>
                        <th>Решение комиссии</th>
                    </tr>
                </thead>
                <tbody>
                    ${task.content.items.map(item => {
            const selectedVal = prevAnswer ? prevAnswer[item.id] : null;
            return `
                            <tr id="row-${item.id}">
                                <td style="font-weight: 500;">${item.name}</td>
                                <td>${item.country}</td>
                                <td><code>${item.registry_no}</code></td>
                                <td style="font-size: 13px; color: ${item.registry_no === 'Отсутствует' ? 'var(--error)' : (item.status_gisp.includes('истек') ? 'var(--warning)' : 'var(--success)')}">${item.status_gisp}</td>
                                <td>
                                    <div class="action-btn-group">
                                        <button class="btn-sm btn-admit ${selectedVal === 'Допустить' ? 'active' : ''}" data-bid="${item.id}" data-action="Допустить">Допустить</button>
                                        <button class="btn-sm btn-reject ${selectedVal === 'Отклонить' ? 'active' : ''}" data-bid="${item.id}" data-action="Отклонить">Отклонить</button>
                                    </div>
                                </td>
                            </tr>
                        `;
        }).join('')}
                </tbody>
            </table>
        `;

        const decisions = prevAnswer || {};
        box.querySelectorAll('.btn-sm').forEach(btn => {
            btn.onclick = (e) => {
                const bid = e.target.getAttribute('data-bid');
                const action = e.target.getAttribute('data-action');

                const parent = e.target.parentElement;
                parent.querySelectorAll('.btn-sm').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');

                decisions[bid] = action;
                localStorage.setItem(draftKey, JSON.stringify(decisions));
            };
        });
        container.appendChild(box);

    } else if (task.type === 'practice_eis') {
        const box = document.createElement('div');
        box.innerHTML = `<h3 style="font-size: 16px; font-weight: 600; margin-bottom: 15px;">Конструктор описания объекта закупки в ЕИС</h3>`;

        const form = document.createElement('div');
        form.className = 'eis-form';

        const corrections = prevAnswer || {};

        task.content.fields.forEach(field => {
            const fCard = document.createElement('div');
            fCard.className = 'glass-panel eis-field';

            const selectedVal = corrections[field.id];
            const isCorrect = selectedVal && selectedVal !== 'Оставить без изменений';

            fCard.innerHTML = `
                <div class="eis-field-header">
                    <span>${field.label}</span>
                    <span style="color: ${isCorrect ? 'var(--success)' : 'var(--error)'}; font-size: 13px; font-weight: 600;">
                        ${isCorrect ? '✓ Исправлено' : '⚠ Требует исправления'}
                    </span>
                </div>
                <div class="eis-field-value ${isCorrect ? 'corrected' : ''}" id="val-${field.id}">
                    <span id="text-${field.id}">${selectedVal ? `${field.value} ➔ [${selectedVal}]` : field.value}</span>
                    <select class="input-field" data-field="${field.id}" style="width: 250px; padding: 6px 12px; font-size: 13px;">
                        <option value="">-- Выберите действие --</option>
                        ${field.options.map(opt => `<option value="${opt}" ${selectedVal === opt ? 'selected' : ''}>${opt}</option>`).join('')}
                    </select>
                </div>
            `;

            fCard.querySelector('select').onchange = (e) => {
                const val = e.target.value;
                const textSpan = document.getElementById(`text-${field.id}`);
                const valDiv = document.getElementById(`val-${field.id}`);

                if (val && val !== 'Оставить без изменений') {
                    textSpan.innerText = `${field.value} ➔ [${val}]`;
                    valDiv.classList.add('corrected');
                } else {
                    textSpan.innerText = field.value;
                    valDiv.classList.remove('corrected');
                }

                corrections[field.id] = val;
                localStorage.setItem(draftKey, JSON.stringify(corrections));
            };
            form.appendChild(fCard);
        });
        box.appendChild(form);
        container.appendChild(box);

    } else if (task.type === 'practice_etp') {
        const box = document.createElement('div');
        box.className = 'glass-panel';
        box.style.padding = '25px';

        const bid = task.content.bid;
        const savedVal = prevAnswer || {};

        box.innerHTML = `
            <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 20px;">Интерфейс рассмотрения вторых частей заявок (Росэторг)</h3>
            
            <div class="etp-bid-card">
                <div class="etp-meta-grid">
                    <span class="etp-meta-label">Номер заявки:</span>
                    <span><strong>${bid.id}</strong></span>
                    <span class="etp-meta-label">Поставщик:</span>
                    <span>${bid.supplier}</span>
                    <span class="etp-meta-label">Товар:</span>
                    <span>${bid.product}</span>
                </div>
                <div class="etp-meta-label" style="margin-bottom: 8px;">Характеристики из заявки:</div>
                <div class="etp-characteristics">"${bid.characteristics}"</div>
            </div>
            
            <div class="form-group">
                <label>Решение комиссии по заявке</label>
                <div class="action-btn-group" style="margin-top: 8px;">
                    <button class="btn-sm btn-admit ${savedVal.action === 'Допустить' ? 'active' : ''}" id="etp-act-admit">Допустить</button>
                    <button class="btn-sm btn-reject ${savedVal.action === 'Отклонить' ? 'active' : ''}" id="etp-act-reject">Отклонить</button>
                </div>
            </div>
            
            <div id="etp-rejection-form" style="display: ${savedVal.action === 'Отклонить' ? 'block' : 'none'}; margin-top: 25px;">
                <div class="form-group">
                    <label for="etp-basis">Законное основание отклонения</label>
                    <select id="etp-basis" class="input-field" style="margin-top: 8px;">
                        <option value="">-- Выберите статью закона --</option>
                        ${task.content.bases.map(b => `<option value="${b}" ${savedVal.basis === b ? 'selected' : ''}>${b}</option>`).join('')}
                    </select>
                </div>
                
                <div class="form-group" style="margin-top: 20px;">
                    <label for="etp-justification">Текст мотивированного обоснования решения комиссии</label>
                    <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 8px;">
                        💡 <em>Укажите в обосновании ссылку на статью 48 и конкретные причины отклонения.</em>
                    </div>
                    <textarea id="etp-justification" class="input-field" style="height: 120px; font-size: 14px; line-height: 1.5; resize: none; margin-top: 8px;" placeholder="Пример: Заявка №4 отклоняется на основании п. 1 ч. 12 ст. 48 Закона № 44-ФЗ из-за непредоставления конкретных показателей...">${savedVal.justification || ''}</textarea>
                </div>
            </div>
        `;

        const rejForm = box.querySelector('#etp-rejection-form');
        const admitBtn = box.querySelector('#etp-act-admit');
        const rejectBtn = box.querySelector('#etp-act-reject');
        const basisSelect = box.querySelector('#etp-basis');
        const justificationText = box.querySelector('#etp-justification');

        const saveEtpDraft = () => {
            const draft = {
                action: admitBtn.classList.contains('active') ? 'Допустить' : (rejectBtn.classList.contains('active') ? 'Отклонить' : null),
                basis: basisSelect.value,
                justification: justificationText.value
            };
            localStorage.setItem(draftKey, JSON.stringify(draft));
        };

        admitBtn.onclick = () => {
            admitBtn.classList.add('active');
            rejectBtn.classList.remove('active');
            rejForm.style.display = 'none';
            saveEtpDraft();
        };

        rejectBtn.onclick = () => {
            rejectBtn.classList.add('active');
            admitBtn.classList.remove('active');
            rejForm.style.display = 'block';
            saveEtpDraft();
        };

        basisSelect.onchange = saveEtpDraft;
        justificationText.oninput = saveEtpDraft;
        container.appendChild(box);

    } else if (task.type === 'practice_fas') {
        const box = document.createElement('div');
        box.className = 'glass-panel';
        box.style.padding = '25px';

        const comp = task.content.complaint;
        const savedVal = prevAnswer || { arguments: [], file: null };

        box.innerHTML = `
            <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 20px;">Личный кабинет ФАС РФ — Дистанционное Заседание по Жалобам</h3>
            
            <div class="etp-bid-card" style="border-left-color: var(--warning);">
                <div class="etp-meta-grid">
                    <span class="etp-meta-label">Номер спора:</span>
                    <span><strong>${comp.id}</strong></span>
                    <span class="etp-meta-label">Заявитель (Поставщик):</span>
                    <span>${comp.supplier}</span>
                    <span class="etp-meta-label">Предмет жалобы:</span>
                    <span style="color: var(--warning);">${comp.subject}</span>
                </div>
            </div>
            
            <div class="form-group">
                <label>Выберите обоснованные возражения Заказчика (выберите все подходящие)</label>
                <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 10px;">
                    ${comp.arguments_options.map(arg => {
            const isChecked = savedVal.arguments.includes(arg);
            return `
                            <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer; font-size: 14px;">
                                <input type="checkbox" class="fas-arg-cb" value="${arg}" ${isChecked ? 'checked' : ''} style="margin-top: 3px; accent-color: var(--primary);">
                                <span>${arg}</span>
                            </label>
                        `;
        }).join('')}
                </div>
            </div>
            
            <div class="form-group" style="margin-top: 25px;">
                <label>Прикрепите ключевой файл переписки (доказательство)</label>
                <div class="fas-drop-zone" id="fas-dropzone">
                    <div class="fas-drop-zone-icon">📁</div>
                    <p style="font-weight: 500; font-size: 14px;">Нажмите здесь, чтобы выбрать файл из симулированной файловой системы</p>
                    <p style="font-size: 12px; color: var(--text-muted); margin-top: 5px;">Разрешенные файлы: PDF, DOCX</p>
                </div>
                
                <div class="fas-file-list" id="fas-files-container" style="display: ${savedVal.file ? 'flex' : 'none'};">
                    <div class="fas-file-item">
                        <span style="font-size: 14px; font-weight: 500;">📄 <span id="fas-file-name">${savedVal.file || ''}</span></span>
                        <span class="fas-file-item-delete" id="btn-delete-fas-file">Удалить</span>
                    </div>
                </div>
            </div>
        `;

        const saveFasDraft = () => {
            const checkedArgs = [];
            box.querySelectorAll('.fas-arg-cb:checked').forEach(cb => {
                checkedArgs.push(cb.value);
            });
            const draft = {
                arguments: checkedArgs,
                file: box.querySelector('#fas-files-container').style.display === 'flex' ? box.querySelector('#fas-file-name').innerText : null
            };
            localStorage.setItem(draftKey, JSON.stringify(draft));
        };

        box.querySelectorAll('.fas-arg-cb').forEach(cb => {
            cb.onchange = saveFasDraft;
        });

        const dropzone = box.querySelector('#fas-dropzone');
        const fileContainer = box.querySelector('#fas-files-container');
        const fileNameSpan = box.querySelector('#fas-file-name');

        dropzone.onclick = () => {
            const file = prompt("Симулированный выбор файла. Введите название файла для загрузки:\nДоступны: Уведомление_без_ТПП.pdf, Проект_контракта.pdf", "Уведомление_без_ТПП.pdf");
            if (file) {
                fileNameSpan.innerText = file;
                fileContainer.style.display = 'flex';
                saveFasDraft();
                showToast(`Файл ${file} успешно прикреплен.`, 'success');
            }
        };

        box.querySelector('#btn-delete-fas-file').onclick = () => {
            fileContainer.style.display = 'none';
            fileNameSpan.innerText = '';
            saveFasDraft();
        };
        container.appendChild(box);

    } else if (task.type === 'practice_calculator') {
        const box = document.createElement('div');
        box.className = 'calculator-box';
        const savedVal = prevAnswer || {};

        box.innerHTML = `
            <div class="form-group">
                <label>Выберите правовой метод расчета:</label>
                <select id="calc-method" class="input-field">
                    <option value="">${task.content.placeholder_method || '-- Выберите метод --'}</option>
                    ${task.content.methods.map(m => `<option value="${m}" ${savedVal.method === m ? 'selected' : ''}>${m}</option>`).join('')}
                </select>
            </div>
            <div class="form-group">
                <label>Рассчитанная сумма в рублях (целое число без пробелов):</label>
                <input type="number" id="calc-val" class="input-field" placeholder="${task.content.placeholder_value || 'Введите сумму'}" value="${savedVal.value || ''}">
            </div>
        `;

        const saveDraft = () => {
            const method = box.querySelector('#calc-method').value;
            const value = box.querySelector('#calc-val').value;
            localStorage.setItem(draftKey, JSON.stringify({ method, value }));
        };
        box.querySelector('#calc-method').onchange = saveDraft;
        box.querySelector('#calc-val').oninput = saveDraft;
        container.appendChild(box);

    } else if (task.type === 'practice_audit') {
        const box = document.createElement('div');
        box.className = 'audit-doc-panel';
        const savedVal = prevAnswer || {};

        box.innerHTML = `
            ${task.content.document_lines.map((line, i) => {
            const isSelected = savedVal.line === line;
            return `
                    <div class="audit-line ${isSelected ? 'selected' : ''}" data-index="${i}">
                        ${line}
                    </div>
                `;
        }).join('')}
        `;

        box.querySelectorAll('.audit-line').forEach(el => {
            el.onclick = () => {
                box.querySelectorAll('.audit-line').forEach(x => x.classList.remove('selected'));
                el.classList.add('selected');
                const lineText = task.content.document_lines[parseInt(el.getAttribute('data-index'))];
                localStorage.setItem(draftKey, JSON.stringify({ line: lineText }));
            };
        });
        container.appendChild(box);

    } else if (task.type === 'practice_dialogue') {
        const box = document.createElement('div');
        box.className = 'dialogue-chat-container';
        const savedVal = prevAnswer || {};

        box.innerHTML = `
            <div class="dialogue-bubble system">
                <strong>Ситуация:</strong><br>
                ${task.content.text}
            </div>
            <div class="dialogue-options-list">
                <label style="font-size: 14px; color: var(--text-muted); font-weight: 600;">Выберите законное и верное решение:</label>
                ${task.content.options.map((opt, i) => {
            const isSelected = savedVal.correct === opt;
            return `
                        <div class="dialogue-option-card ${isSelected ? 'selected' : ''}" data-index="${i}">
                            ${opt}
                        </div>
                    `;
        }).join('')}
            </div>
        `;

        box.querySelectorAll('.dialogue-option-card').forEach(el => {
            el.onclick = () => {
                box.querySelectorAll('.dialogue-option-card').forEach(x => x.classList.remove('selected'));
                el.classList.add('selected');
                const optText = task.content.options[parseInt(el.getAttribute('data-index'))];
                localStorage.setItem(draftKey, JSON.stringify({ correct: optText }));
            };
        });
        container.appendChild(box);

    } else if (task.type === 'practice_eis_notice') {
        const box = document.createElement('div');
        box.className = 'eis-notice-wrapper';
        const savedVal = prevAnswer || { okpd2: '', nmcc: '', confirm_sec: '', delivery_term: '', execution_files: [], stage: 'pub', bg_attached: false };

        const renderEISStage = (stage) => {
            savedVal.stage = stage;
            box.innerHTML = `
                <div class="eis-stage-header">
                    <span class="eis-stage-tab ${stage === 'pub' ? 'active' : 'completed'}">1. Публикация извещения</span>
                    <span class="eis-stage-tab ${stage === 'sign' ? 'active' : (stage === 'exec' ? 'completed' : '')}">2. Заключение</span>
                    <span class="eis-stage-tab ${stage === 'exec' ? 'active' : ''}">3. Исполнение</span>
                </div>
            `;

            const stageBody = document.createElement('div');
            stageBody.style.marginTop = '20px';

            if (stage === 'pub') {
                stageBody.innerHTML = `
                    <div class="form-group">
                        <label>Наименование объекта закупки:</label>
                        <input type="text" id="eis-notice-name" class="input-field" value="Поставка канцелярских принадлежностей" readonly>
                    </div>
                    <div class="form-group">
                        <label>Код ОКПД2:</label>
                        <select id="eis-notice-okpd2" class="input-field">
                            <option value="">-- Выберите ОКПД2 --</option>
                            <option value="17.23.13 (Тетради)" ${savedVal.okpd2 === '17.23.13 (Тетради)' ? 'selected' : ''}>17.23.13 (Тетради)</option>
                            <option value="26.20.11 (Ноутбуки)" ${savedVal.okpd2 === '26.20.11 (Ноутбуки)' ? 'selected' : ''}>26.20.11 (Ноутбуки)</option>
                            <option value="27.51.11 (Холодильники)" ${savedVal.okpd2 === '27.51.11 (Холодильники)' ? 'selected' : ''}>27.51.11 (Холодильники)</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Начальная (максимальная) цена контракта (НМЦК):</label>
                        <input type="number" id="eis-notice-nmcc" class="input-field" placeholder="Например: 500000" value="${savedVal.nmcc || ''}">
                        <div id="eis-auto-calc-sec" class="auto-calc-msg" style="display: ${savedVal.nmcc ? 'block' : 'none'};">
                            Размер обеспечения (10%) = <span id="auto-calc-val">${savedVal.nmcc ? Math.round(savedVal.nmcc * 0.1) : 0}</span> руб.
                        </div>
                    </div>
                    <div class="form-group" style="margin-top: 15px;">
                        <label>Введите размер обеспечения для подтверждения:</label>
                        <input type="number" id="eis-notice-confirm" class="input-field" placeholder="Подтвердите сумму обеспечения" value="${savedVal.confirm_sec || ''}">
                    </div>
                    <div class="form-group">
                        <label>Сроки поставки:</label>
                        <select id="eis-notice-term" class="input-field">
                            <option value="">-- Выберите сроки --</option>
                            <option value="В течение 2 календарных дней с даты заключения" ${savedVal.delivery_term === 'В течение 2 календарных дней с даты заключения' ? 'selected' : ''}>В течение 2 календарных дней с даты заключения</option>
                            <option value="Не менее 10 рабочих дней с момента заключения контракта" ${savedVal.delivery_term === 'Не менее 10 рабочих дней с момента заключения контракта' ? 'selected' : ''}>Не менее 10 рабочих дней с момента заключения контракта</option>
                        </select>
                    </div>
                    <button type="button" class="btn" id="eis-go-sign" style="margin-top: 15px;">Далее: Заключение контракта →</button>
                `;

                const nmccInput = stageBody.querySelector('#eis-notice-nmcc');
                const calcMsg = stageBody.querySelector('#eis-auto-calc-sec');
                const calcSpan = stageBody.querySelector('#auto-calc-val');
                const confirmInput = stageBody.querySelector('#eis-notice-confirm');
                const okpdSelect = stageBody.querySelector('#eis-notice-okpd2');
                const termSelect = stageBody.querySelector('#eis-notice-term');

                const updateNoticeDraft = () => {
                    savedVal.okpd2 = okpdSelect.value;
                    savedVal.nmcc = nmccInput.value;
                    savedVal.confirm_sec = confirmInput.value;
                    savedVal.delivery_term = termSelect.value;
                    localStorage.setItem(draftKey, JSON.stringify(savedVal));
                };

                nmccInput.oninput = () => {
                    const nmcc = parseFloat(nmccInput.value) || 0;
                    if (nmcc > 0) {
                        calcSpan.innerText = Math.round(nmcc * 0.1);
                        calcMsg.style.display = 'block';
                    } else {
                        calcMsg.style.display = 'none';
                    }
                    updateNoticeDraft();
                };

                confirmInput.oninput = updateNoticeDraft;
                okpdSelect.onchange = updateNoticeDraft;
                termSelect.onchange = updateNoticeDraft;

                stageBody.querySelector('#eis-go-sign').onclick = () => {
                    if (!savedVal.okpd2 || !savedVal.nmcc || !savedVal.confirm_sec || !savedVal.delivery_term) {
                        showToast('Пожалуйста, заполните все поля на этапе публикации.', 'warning');
                        return;
                    }
                    const expectedSec = Math.round(parseFloat(savedVal.nmcc) * 0.1);
                    if (parseInt(savedVal.confirm_sec) !== expectedSec) {
                        showToast('Ошибка! Введенная сумма подтверждения не совпадает с рассчитанными 10%.', 'error');
                        return;
                    }
                    renderEISStage('sign');
                };

            } else if (stage === 'sign') {
                stageBody.innerHTML = `
                    <div class="glass-panel" style="padding: 20px; border-color: var(--success); margin-bottom: 20px;">
                        <h4 style="color: var(--success); margin-bottom: 10px;">Победитель электронного аукциона:</h4>
                        <div style="display: grid; grid-template-columns: 120px 1fr; gap: 10px; font-size: 14px;">
                            <span class="etp-meta-label">Организация:</span><strong>ООО "КанцЛидер"</strong>
                            <span class="etp-meta-label">ИНН:</span><span>6732991040</span>
                            <span class="etp-meta-label">Цена контракта:</span><strong style="color: #fff;">480 000 руб.</strong>
                            <span class="etp-meta-label">Обеспечение:</span><span>Предоставляется независимая гарантия</span>
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label>Обеспечение исполнения контракта:</label>
                        <button type="button" class="btn-sm" id="btn-attach-bg" style="width: 100%; height: 45px; border-color: var(--primary); color: var(--primary);">
                            ${savedVal.bg_attached ? '✓ Гарантия_Победителя.pdf' : '📎 Прикрепить банковскую гарантию'}
                        </button>
                        <div id="bg-filename-label" style="margin-top: 8px; font-size: 13px; color: var(--text-muted); text-align: center; display: ${savedVal.bg_attached ? 'block' : 'none'};">
                            Прикреплен файл: <strong>Гарантия_Победителя.pdf</strong>
                        </div>
                    </div>
                    
                    <div style="display: flex; gap: 15px; margin-top: 20px;">
                        <button type="button" class="btn-sm" id="eis-sign-back" style="width: 120px;">← Назад</button>
                        <button type="button" class="btn" id="eis-go-exec" style="flex-grow: 1;">Далее: Исполнение →</button>
                    </div>
                `;

                stageBody.querySelector('#btn-attach-bg').onclick = () => {
                    savedVal.bg_attached = true;
                    stageBody.querySelector('#btn-attach-bg').innerText = '✓ Гарантия_Победителя.pdf';
                    stageBody.querySelector('#bg-filename-label').style.display = 'block';
                    localStorage.setItem(draftKey, JSON.stringify(savedVal));
                    showToast('Банковская гарантия прикреплена.', 'success');
                };

                stageBody.querySelector('#eis-sign-back').onclick = () => {
                    renderEISStage('pub');
                };

                stageBody.querySelector('#eis-go-exec').onclick = () => {
                    if (!savedVal.bg_attached) {
                        showToast('Пожалуйста, прикрепите банковскую гарантию победителя.', 'warning');
                        return;
                    }
                    renderEISStage('exec');
                };

            } else if (stage === 'exec') {
                const actAttached = savedVal.execution_files.includes('Акт_приемки.pdf');
                const payAttached = savedVal.execution_files.includes('Платежка.pdf');

                stageBody.innerHTML = `
                    <p style="font-size: 14px; color: var(--text-muted); margin-bottom: 20px;">
                        После поставки товаров загрузите документы о приемке и оплате для официального закрытия этапа исполнения в реестре контрактов (ст. 94, 103).
                    </p>
                    
                    <div class="eis-notice-files-box" style="margin-bottom: 20px;">
                        <div class="form-group" style="margin-bottom: 15px;">
                            <button type="button" class="btn-sm" id="btn-upload-act" style="width: 100%; border-color: var(--primary); color: ${actAttached ? 'var(--success)' : 'var(--text-main)'};">
                                ${actAttached ? '✓ Акт_приемки.pdf прикреплен' : '📎 Прикрепить Акт приемки (Акт_приемки.pdf)'}
                            </button>
                        </div>
                        <div class="form-group" style="margin-bottom: 0;">
                            <button type="button" class="btn-sm" id="btn-upload-pay" style="width: 100%; border-color: var(--primary); color: ${payAttached ? 'var(--success)' : 'var(--text-main)'};">
                                ${payAttached ? '✓ Платежка.pdf прикреплена' : '📎 Прикрепить Платежное поручение (Платежка.pdf)'}
                            </button>
                        </div>
                    </div>
                    
                    <div style="display: flex; gap: 15px;">
                        <button type="button" class="btn-sm" id="eis-exec-back" style="width: 120px;">← Назад</button>
                        <span style="flex-grow: 1; text-align: center; color: var(--text-muted); font-size: 13px; padding-top: 10px;">
                            Все этапы заполнены. Отправьте ответ.
                        </span>
                    </div>
                `;

                stageBody.querySelector('#btn-upload-act').onclick = () => {
                    if (!savedVal.execution_files.includes('Акт_приемки.pdf')) {
                        savedVal.execution_files.push('Акт_приемки.pdf');
                    }
                    stageBody.querySelector('#btn-upload-act').innerText = '✓ Акт_приемки.pdf прикреплен';
                    stageBody.querySelector('#btn-upload-act').style.color = 'var(--success)';
                    localStorage.setItem(draftKey, JSON.stringify(savedVal));
                    showToast('Акт приемки прикреплен.', 'success');
                };

                stageBody.querySelector('#btn-upload-pay').onclick = () => {
                    if (!savedVal.execution_files.includes('Платежка.pdf')) {
                        savedVal.execution_files.push('Платежка.pdf');
                    }
                    stageBody.querySelector('#btn-upload-pay').innerText = '✓ Платежка.pdf прикреплена';
                    stageBody.querySelector('#btn-upload-pay').style.color = 'var(--success)';
                    localStorage.setItem(draftKey, JSON.stringify(savedVal));
                    showToast('Платежное поручение прикреплено.', 'success');
                };

                stageBody.querySelector('#eis-exec-back').onclick = () => {
                    renderEISStage('sign');
                };
            }
            box.appendChild(stageBody);
        };
        renderEISStage(savedVal.stage || 'pub');
        container.appendChild(box);

    } else if (task.type === 'practice_etp_laptops') {
        const box = document.createElement('div');
        box.className = 'glass-panel';
        box.style.padding = '25px';
        const savedVal = prevAnswer || { lap_1: '', lap_2: '', lap_3: '', is_protocol_formed: false, correct_cert: '', signed: false };

        const renderETPLaptops = () => {
            box.innerHTML = `
                <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 15px;">Рассмотрение заявок участников: Ноутбуки (ОКПД2 26.20.11)</h3>
                <div style="font-size: 13.5px; color: var(--text-muted); margin-bottom: 20px;">
                    Проверьте реестровые записи ГИСП участников. Два российских участника с активными записями, один иностранный (Asus Тайвань, записи нет). Отклоните иностранную заявку, допустите российские.
                </div>
                
                <table class="gisp-table" style="margin-bottom: 25px;">
                    <thead>
                        <tr>
                            <th>Товар и Производитель</th>
                            <th>Страна</th>
                            <th>ГИСП Запись</th>
                            <th>Решение</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${task.content.items.map(item => {
                const val = savedVal[item.id];
                return `
                                <tr>
                                    <td><strong>${item.name}</strong></td>
                                    <td>${item.country}</td>
                                    <td style="font-size: 13px; color: ${item.registry_no === 'Отсутствует' ? 'var(--error)' : 'var(--success)'}">
                                        <code>${item.registry_no || 'Отсутствует'}</code><br>
                                        ${item.status_gisp}
                                    </td>
                                    <td>
                                        <div class="action-btn-group">
                                            <button class="btn-sm btn-admit ${val === 'Допустить' ? 'active' : ''}" data-lap="${item.id}" data-action="Допустить">Допустить</button>
                                            <button class="btn-sm btn-reject ${val === 'Отклонить' ? 'active' : ''}" data-lap="${item.id}" data-action="Отклонить">Отклонить</button>
                                        </div>
                                    </td>
                                </tr>
                            `;
            }).join('')}
                    </tbody>
                </table>
                
                <div id="protocol-formation-area" style="display: ${savedVal.lap_1 && savedVal.lap_2 && savedVal.lap_3 ? 'block' : 'none'}; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 20px;">
                    <button type="button" class="btn" id="btn-form-protocol" style="background: var(--secondary-gradient); box-shadow: 0 4px 15px rgba(30,136,229,0.3); display: ${!savedVal.is_protocol_formed ? 'block' : 'none'};">
                        Сформировать итоговый протокол
                    </button>
                </div>
                
                <div id="protocol-signed-box" style="display: ${savedVal.signed ? 'block' : 'none'};">
                    <div class="signed-protocol-doc">
                        <div class="signed-protocol-header">✓ Протокол подписан электронной подписью</div>
                        <div style="font-size:13px; line-height:1.6;">
                            <strong>Дата подписания:</strong> <span id="sig-date">${new Date().toLocaleDateString('ru-RU')}</span><br>
                            <strong>Номер протокола:</strong> <span id="sig-num">ПИ-4809-2026</span><br>
                            <strong>Подписант:</strong> <span id="sig-user">${savedVal.correct_cert}</span><br>
                            <strong>НМЦК в закупке:</strong> 1 200 000 руб.<br>
                            <span style="color:var(--success); font-weight:600;">Статус: Протокол опубликован на ЕЭТП. Запись занесена в лог.</span>
                        </div>
                    </div>
                </div>
            `;

            box.querySelectorAll('button[data-lap]').forEach(btn => {
                btn.onclick = (e) => {
                    const lapId = btn.getAttribute('data-lap');
                    const act = btn.getAttribute('data-action');

                    const parent = btn.parentElement;
                    parent.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                    btn.classList.add('active');

                    savedVal[lapId] = act;
                    localStorage.setItem(draftKey, JSON.stringify(savedVal));

                    if (savedVal.lap_1 && savedVal.lap_2 && savedVal.lap_3) {
                        box.querySelector('#protocol-formation-area').style.display = 'block';
                    }
                };
            });

            box.querySelector('#btn-form-protocol').onclick = () => {
                if (savedVal.lap_1 !== 'Допустить' || savedVal.lap_2 !== 'Допустить' || savedVal.lap_3 !== 'Отклонить') {
                    showToast('Ошибка! Проверьте правильность решений по заявкам перед формированием протокола. Asus должен быть отклонен.', 'error');
                    return;
                }

                savedVal.is_protocol_formed = true;
                localStorage.setItem(draftKey, JSON.stringify(savedVal));
                triggerSigModal();
            };
        };

        const triggerSigModal = () => {
            const overlay = document.createElement('div');
            overlay.className = 'etp-sig-overlay';
            overlay.innerHTML = `
                <div class="glass-panel etp-sig-modal">
                    <h3 style="font-size: 18px; font-weight:600; margin-bottom: 20px;">Подписание итогового протокола</h3>
                    <p style="font-size:14px; color:var(--text-muted); margin-bottom: 20px;">
                        Выберите квалифицированный сертификат руководителя для формирования электронной цифровой подписи (ЭЦП).
                    </p>
                    <div class="form-group">
                        <select id="sig-cert-select" class="input-field">
                            <option value="">-- Выберите сертификат --</option>
                            ${task.content.certificates.map(c => `<option value="${c}">${c}</option>`).join('')}
                        </select>
                    </div>
                    
                    <div id="sig-anim-area" style="display:none; margin-top:25px;">
                        <div class="pulsing-lock-container">🔒</div>
                        <div style="font-weight:600; margin-bottom:8px; font-size:15px;" id="sig-anim-text">Формирование ЭЦП...</div>
                        <div class="sig-progress-bar">
                            <div class="sig-progress-fill" id="sig-fill"></div>
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);

            const select = overlay.querySelector('#sig-cert-select');
            const animArea = overlay.querySelector('#sig-anim-area');
            const progressFill = overlay.querySelector('#sig-fill');
            const animText = overlay.querySelector('#sig-anim-text');

            select.onchange = () => {
                const cert = select.value;
                if (!cert) return;

                select.disabled = true;
                animArea.style.display = 'block';

                let pct = 0;
                const interval = setInterval(() => {
                    pct += 5;
                    progressFill.style.width = `${pct}%`;
                    if (pct >= 100) {
                        clearInterval(interval);

                        animText.innerHTML = `<span style="color:var(--success);">✓ ЭЦП успешно сформирована</span>`;
                        overlay.querySelector('.pulsing-lock-container').innerHTML = '✅';
                        overlay.querySelector('.pulsing-lock-container').style.borderColor = 'var(--success)';
                        overlay.querySelector('.pulsing-lock-container').style.color = 'var(--success)';

                        setTimeout(() => {
                            savedVal.correct_cert = cert;
                            savedVal.signed = true;
                            localStorage.setItem(draftKey, JSON.stringify(savedVal));
                            overlay.remove();
                            renderETPLaptops();
                            showToast(`Протокол подписан ЭЦП ${cert}.`, 'success');
                        }, 1200);
                    }
                }, 100);
            };
        };

        renderETPLaptops();
        container.appendChild(box);

    } else if (task.type === 'practice_minfin') {
        const box = document.createElement('div');
        box.className = 'glass-panel';
        box.style.padding = '25px';
        const savedVal = prevAnswer || { basis: '', justification: '', evidence_file: '', submitted: false };

        const renderMinfin = () => {
            if (savedVal.submitted) {
                box.innerHTML = `
                    <div style="text-align: center; padding: 20px;">
                        <span style="font-size: 40px;">✉️</span>
                        <h3 style="font-size: 18px; font-weight:600; color:var(--success); margin: 15px 0 10px;">Запрос направлен в Минфин РФ</h3>
                        <p style="font-size:14px; color:var(--text-muted); line-height:1.6; margin-bottom: 15px;">
                            Обращение успешно зарегистрировано в системе ГИС АСУБ. Регистрационный номер: <strong>RU-87391-2026</strong>.
                        </p>
                        <div class="signed-log-area" style="text-align:left; font-size:12.5px;">
                            [LOG] Обращение направлено. Основание: ${savedVal.basis}.<br>
                            [LOG] Файл ${savedVal.evidence_file} прикреплен к запросу.<br>
                            [LOG] Обоснование: "${savedVal.justification}"
                        </div>
                    </div>
                `;
                return;
            }

            box.innerHTML = `
                <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 15px;">Личный кабинет — Согласование чрезвычайных закупок</h3>
                <div style="font-size: 13.5px; color: var(--text-muted); margin-bottom: 20px;">
                    Заполните форму обращения в Минфин для согласования аварийной закупки у единственного поставщика по ст. 93.
                </div>
                
                <div class="form-group">
                    <label>Тема обращения:</label>
                    <input type="text" class="input-field" value="Согласование закупки у единственного поставщика в связи с аварийной ситуацией" readonly>
                </div>
                
                <div class="form-group">
                    <label>Основание закупки по ст. 93:</label>
                    <select id="minfin-basis" class="input-field">
                        <option value="">-- Выберите основание --</option>
                        <option value="п. 4 ч. 1 ст. 93 (Малые закупки)" ${savedVal.basis === 'п. 4 ч. 1 ст. 93 (Малые закупки)' ? 'selected' : ''}>п. 4 ч. 1 ст. 93 (Малые закупки)</option>
                        <option value="п. 9 ч. 1 ст. 93 (Аварийная ситуация / форс-мажор)" ${savedVal.basis === 'п. 9 ч. 1 ст. 93 (Аварийная ситуация / форс-мажор)' ? 'selected' : ''}>п. 9 ч. 1 ст. 93 (Аварийная ситуация / форс-мажор)</option>
                        <option value="п. 25 ч. 1 ст. 93 (Несостоявшаяся процедура)" ${savedVal.basis === 'п. 25 ч. 1 ст. 93 (Несостоявшаяся процедура)' ? 'selected' : ''}>п. 25 ч. 1 ст. 93 (Несостоявшаяся процедура)</option>
                    </select>
                </div>
                
                <div class="form-group">
                    <label>Обоснование экстренности ситуации (минимум 15 символов):</label>
                    <textarea id="minfin-just" class="input-field" style="height: 100px; resize:none; font-size:14px;" placeholder="Опишите характер аварии и угрозу...">${savedVal.justification || ''}</textarea>
                </div>
                
                <div class="form-group">
                    <label>Прикрепите Акт аварии (Акт_аварии.pdf):</label>
                    <button type="button" class="btn-sm" id="btn-minfin-file" style="width: 100%; height:45px; border-color: var(--primary); color:${savedVal.evidence_file ? 'var(--success)' : 'var(--primary)'};">
                        ${savedVal.evidence_file ? '✓ Акт_аварии.pdf прикреплен' : '📎 Выбрать файл Акт_аварии.pdf'}
                    </button>
                </div>
            `;

            const basisSel = box.querySelector('#minfin-basis');
            const justText = box.querySelector('#minfin-just');
            const fileBtn = box.querySelector('#btn-minfin-file');

            const saveMinfinDraft = () => {
                savedVal.basis = basisSel.value;
                savedVal.justification = justText.value;
                localStorage.setItem(draftKey, JSON.stringify(savedVal));
            };

            basisSel.onchange = saveMinfinDraft;
            justText.oninput = saveMinfinDraft;

            fileBtn.onclick = () => {
                savedVal.evidence_file = 'Акт_аварии.pdf';
                fileBtn.innerText = '✓ Акт_аварии.pdf прикреплен';
                fileBtn.style.color = 'var(--success)';
                saveMinfinDraft();
                showToast('Файл Акт_аварии.pdf прикреплен.', 'success');
            };
        };

        renderMinfin();
        container.appendChild(box);

    } else if (task.type === 'practice_bi_analytics') {
        const box = document.createElement('div');
        const savedVal = prevAnswer || { correct: '', justification: '' };

        box.innerHTML = `
            <h3 style="font-size: 16px; font-weight: 600; margin-bottom: 20px;">Интерактивная BI-панель управления закупками ведомства</h3>
            
            <div class="bi-dashboard-grid">
                <div class="glass-panel bi-chart-card">
                    <div class="bi-chart-title">Динамика экономии бюджета (%)</div>
                    <svg class="bi-chart-svg" viewBox="0 0 300 150">
                        <polyline points="30,120 80,110 130,40 180,95 230,80 280,30" class="chart-line" />
                        <g class="chart-gridline">
                            <line x1="30" y1="30" x2="280" y2="30" />
                            <line x1="30" y1="75" x2="280" y2="75" />
                            <line x1="30" y1="120" x2="280" y2="120" />
                        </g>
                        <text x="30" y="135" class="chart-label">Янв</text>
                        <text x="80" y="135" class="chart-label">Фев</text>
                        <text x="130" y="135" class="chart-label">Мар</text>
                        <text x="180" y="135" class="chart-label">Апр</text>
                        <text x="230" y="135" class="chart-label">Май</text>
                        <text x="280" y="135" class="chart-label">Июн</text>
                    </svg>
                </div>
                
                <div class="glass-panel bi-chart-card">
                    <div class="bi-chart-title">Среднее снижение цены (%) по группам ОКПД2</div>
                    <svg class="bi-chart-svg" viewBox="0 0 300 150">
                        <rect x="50" y="50" width="35" height="70" class="chart-bar" id="bar-okpd-1" />
                        <rect x="130" y="118" width="35" height="2" class="chart-bar" id="bar-okpd-2" />
                        <rect x="210" y="70" width="35" height="50" class="chart-bar" id="bar-okpd-3" />
                        
                        <line x1="30" y1="120" x2="280" y2="120" class="chart-axis" />
                        
                        <text x="45" y="135" class="chart-label">17.23 (15%)</text>
                        <text x="125" y="135" class="chart-label">26.20 (0%)</text>
                        <text x="205" y="135" class="chart-label">27.51 (8%)</text>
                    </svg>
                </div>
            </div>
            
            <div class="form-group" style="margin-bottom: 20px;">
                <label><strong>${task.content.question}</strong></label>
                <div style="display: flex; flex-direction: column; gap: 12px; margin-top: 10px;">
                    ${task.content.options.map(opt => {
            const isChecked = savedVal.correct === opt;
            return `
                            <label style="display: flex; align-items: center; gap: 12px; cursor: pointer;">
                                <input type="radio" name="bi-problem-opt" value="${opt}" ${isChecked ? 'checked' : ''} style="width: 18px; height: 18px; accent-color: var(--primary);">
                                <span>${opt}</span>
                            </label>
                        `;
        }).join('')}
                </div>
            </div>
            
            <div id="bi-justification-area" style="display: ${savedVal.correct ? 'block' : 'none'}; margin-top: 20px;">
                <div class="form-group">
                    <label for="bi-just-text">${task.content.justification_label}</label>
                    <textarea id="bi-just-text" class="input-field" style="height: 80px; resize:none; font-size:14px; margin-top:8px;" placeholder="Напишите обоснование с использованием ключевых слов (картель, сговор, нулевое снижение)...">${savedVal.justification || ''}</textarea>
                </div>
            </div>
        `;

        const updateBIHighlight = (choice) => {
            const bar = box.querySelector('#bar-okpd-2');
            const area = box.querySelector('#bi-justification-area');

            if (choice === 'Нулевое снижение цены в группе ОКПД2 26.20 — признак картельного сговора') {
                bar.classList.add('highlighted');
            } else {
                bar.classList.remove('highlighted');
            }

            if (choice) {
                area.style.display = 'block';
            } else {
                area.style.display = 'none';
            }
        };

        if (savedVal.correct) {
            setTimeout(() => updateBIHighlight(savedVal.correct), 100);
        }

        box.querySelectorAll('input[name="bi-problem-opt"]').forEach(radio => {
            radio.onchange = () => {
                savedVal.correct = radio.value;
                localStorage.setItem(draftKey, JSON.stringify(savedVal));
                updateBIHighlight(radio.value);
            };
        });

        box.querySelector('#bi-just-text').oninput = (e) => {
            savedVal.justification = e.target.value;
            localStorage.setItem(draftKey, JSON.stringify(savedVal));
        };

        container.appendChild(box);
    }
}

// Submit Task Answer logic
async function submitCurrentTask() {
    const task = state.tasks[state.currentTaskIndex];
    let answerObj = {};
    const draftKey = `simulator_draft_${task.id}`;

    // Read user inputs from DOM
    if (task.type === 'theory') {
        const selected = document.querySelector('input[name="theory-quiz"]:checked');
        if (!selected) {
            showToast('Пожалуйста, выберите вариант ответа.', 'warning');
            return;
        }
        answerObj = { correct: selected.value };

    } else if (task.type === 'practice_gisp') {
        // Collect answers from loaded draft or state
        const savedDraft = localStorage.getItem(draftKey);
        if (!savedDraft) {
            showToast('Пожалуйста, выберите допуск/отклонение для каждой заявки.', 'warning');
            return;
        }
        answerObj = JSON.parse(savedDraft);
        // Make sure all 3 bids are answered
        if (Object.keys(answerObj).length < 3) {
            showToast('Пожалуйста, вынесите решение по всем 3 заявкам.', 'warning');
            return;
        }

    } else if (task.type === 'practice_eis') {
        const savedDraft = localStorage.getItem(draftKey);
        if (!savedDraft) {
            showToast('Пожалуйста, исправьте ТЗ.', 'warning');
            return;
        }
        answerObj = JSON.parse(savedDraft);
        if (Object.keys(answerObj).length < 3 || Object.values(answerObj).some(val => !val)) {
            showToast('Пожалуйста, выберите исправление для каждого поля.', 'warning');
            return;
        }

    } else if (task.type === 'practice_etp') {
        const admitBtn = document.getElementById('etp-act-admit');
        const rejectBtn = document.getElementById('etp-act-reject');
        const basisSelect = document.getElementById('etp-basis');
        const justification = document.getElementById('etp-justification').value;

        if (!admitBtn.classList.contains('active') && !rejectBtn.classList.contains('active')) {
            showToast('Выберите решение: Допустить или Отклонить.', 'warning');
            return;
        }

        const action = admitBtn.classList.contains('active') ? 'Допустить' : 'Отклонить';
        if (action === 'Отклонить') {
            if (!basisSelect.value) {
                showToast('Выберите основание отклонения.', 'warning');
                return;
            }
            if (!justification.trim()) {
                showToast('Пожалуйста, напишите мотивированное обоснование.', 'warning');
                return;
            }
        }

        answerObj = {
            action: action,
            basis: basisSelect.value,
            justification: justification
        };

    } else if (task.type === 'practice_fas') {
        const checkedArgs = [];
        document.querySelectorAll('.fas-arg-cb:checked').forEach(cb => {
            checkedArgs.push(cb.value);
        });

        const fileContainer = document.getElementById('fas-files-container');
        const fileName = document.getElementById('fas-file-name').innerText;
        const file = fileContainer.style.display === 'flex' ? fileName : null;

        if (checkedArgs.length === 0) {
            showToast('Выберите хотя бы один аргумент для защиты.', 'warning');
            return;
        }

        answerObj = {
            arguments: checkedArgs,
            file: file
        };
    } else if (task.type === 'practice_calculator') {
        const methodSelect = document.getElementById('calc-method');
        const valueInput = document.getElementById('calc-val');
        if (!methodSelect || !methodSelect.value) {
            showToast('Пожалуйста, выберите метод обоснования.', 'warning');
            return;
        }
        if (!valueInput || !valueInput.value) {
            showToast('Пожалуйста, введите рассчитанную сумму.', 'warning');
            return;
        }
        answerObj = {
            method: methodSelect.value,
            value: valueInput.value
        };
    } else if (task.type === 'practice_audit') {
        const selectedLineEl = document.querySelector('.audit-line.selected');
        if (!selectedLineEl) {
            showToast('Пожалуйста, выберите строку с нарушением в документе.', 'warning');
            return;
        }
        answerObj = {
            line: selectedLineEl.innerText.trim()
        };
    } else if (task.type === 'practice_dialogue') {
        const selectedOptEl = document.querySelector('.dialogue-option-card.selected');
        if (!selectedOptEl) {
            showToast('Пожалуйста, выберите один из вариантов решения.', 'warning');
            return;
        }
        answerObj = {
            correct: selectedOptEl.innerText.trim()
        };
    } else if (task.type === 'practice_eis_notice') {
        const savedDraft = localStorage.getItem(draftKey);
        if (!savedDraft) {
            showToast('Пожалуйста, заполните извещение и выполните этапы контракта.', 'warning');
            return;
        }
        const parsed = JSON.parse(savedDraft);
        if (!parsed.okpd2 || !parsed.nmcc || !parsed.confirm_sec || !parsed.delivery_term) {
            showToast('Пожалуйста, заполните все обязательные поля на первом этапе (Публикация).', 'warning');
            return;
        }
        if (!parsed.bg_attached) {
            showToast('Пожалуйста, прикрепите банковскую гарантию на втором этапе (Заключение).', 'warning');
            return;
        }
        if (!parsed.execution_files || parsed.execution_files.length < 2) {
            showToast('Пожалуйста, загрузите оба подтверждающих документа на этапе исполнения (Акт и Платежка).', 'warning');
            return;
        }
        answerObj = {
            okpd2: parsed.okpd2,
            nmcc: parsed.nmcc,
            confirm_sec: parsed.confirm_sec,
            delivery_term: parsed.delivery_term,
            execution_files: parsed.execution_files
        };
    } else if (task.type === 'practice_etp_laptops') {
        const savedDraft = localStorage.getItem(draftKey);
        if (!savedDraft) {
            showToast('Пожалуйста, примите решения по заявкам и подпишите протокол.', 'warning');
            return;
        }
        const parsed = JSON.parse(savedDraft);
        if (!parsed.lap_1 || !parsed.lap_2 || !parsed.lap_3) {
            showToast('Пожалуйста, вынесите решения по всем 3 заявкам.', 'warning');
            return;
        }
        if (!parsed.is_protocol_formed) {
            showToast('Пожалуйста, сформируйте итоговый протокол.', 'warning');
            return;
        }
        if (!parsed.signed || !parsed.correct_cert) {
            showToast('Пожалуйста, подпишите сформированный протокол электронной подписью.', 'warning');
            return;
        }
        answerObj = {
            lap_1: parsed.lap_1,
            lap_2: parsed.lap_2,
            lap_3: parsed.lap_3,
            correct_cert: parsed.correct_cert
        };
    } else if (task.type === 'practice_minfin') {
        const basisSelect = document.getElementById('minfin-basis');
        const justificationText = document.getElementById('minfin-just');

        const savedDraft = localStorage.getItem(draftKey);
        const parsed = savedDraft ? JSON.parse(savedDraft) : {};
        const evidenceFile = parsed.evidence_file;

        if (!basisSelect || !basisSelect.value) {
            showToast('Пожалуйста, выберите основание закупки.', 'warning');
            return;
        }
        if (!justificationText || !justificationText.value.trim() || justificationText.value.trim().length < 15) {
            showToast('Пожалуйста, напишите подробное обоснование (минимум 15 символов).', 'warning');
            return;
        }
        if (!evidenceFile) {
            showToast('Пожалуйста, прикрепите Акт аварии (Акт_аварии.pdf).', 'warning');
            return;
        }

        answerObj = {
            basis: basisSelect.value,
            justification: justificationText.value,
            evidence_file: evidenceFile,
            submitted: true
        };
    } else if (task.type === 'practice_bi_analytics') {
        const selectedOpt = document.querySelector('input[name="bi-problem-opt"]:checked');
        const justificationText = document.getElementById('bi-just-text');

        if (!selectedOpt) {
            showToast('Пожалуйста, выберите стратегический вывод.', 'warning');
            return;
        }
        if (!justificationText || !justificationText.value.trim()) {
            showToast('Пожалуйста, напишите обоснование.', 'warning');
            return;
        }

        answerObj = {
            correct: selectedOpt.value,
            justification: justificationText.value
        };
    }

    const timeSpent = Math.round((Date.now() - state.taskLoadTime) / 1000);

    const result = await apiPost('/api/tasks/submit', {
        user_id: state.user.id,
        case_id: state.currentCaseId,
        task_id: task.id,
        selected_answer: JSON.stringify(answerObj),
        time_spent: timeSpent
    });

    // Clear draft storage
    localStorage.removeItem(draftKey);

    // Render feedback
    const fb = document.getElementById('feedback-panel');
    fb.style.display = 'block';

    if (result.is_correct) {
        fb.className = 'glass-panel';
        fb.style.background = 'rgba(0, 230, 118, 0.08)';
        fb.style.borderColor = 'var(--success)';
        fb.innerHTML = `
            <div style="font-weight: 600; font-size: 16px; color: var(--success); margin-bottom: 8px;">Решение принято!</div>
            <p>${result.feedback}</p>
        `;
        showToast('Задание успешно выполнено!', 'success');

        // Show next button
        document.getElementById('btn-next-step').style.display = 'inline-block';
        document.getElementById('btn-submit-task').style.display = 'none';

        // Update user grade in state if updated on server
        if (result.grade_updated) {
            state.user.grade = result.current_grade;
            localStorage.setItem('currentUser', JSON.stringify(state.user));
            showToast(`Поздравляем! Ваш грейд повышен до ${result.current_grade}! 🎉`, 'success');

            // Re-render Navbar badge
            const badge = document.getElementById('nav-user-grade');
            badge.className = `badge badge-${state.user.grade.toLowerCase()}`;
            badge.innerText = state.user.grade;
        }
    } else {
        fb.className = 'glass-panel';
        fb.style.background = 'rgba(255, 23, 68, 0.08)';
        fb.style.borderColor = 'var(--error)';
        fb.innerHTML = `
            <div style="font-weight: 600; font-size: 16px; color: var(--error); margin-bottom: 8px;">Ошибка в ответе</div>
            <p>${result.feedback}</p>
            <p style="margin-top: 10px; font-size: 13px; color: var(--text-muted);">
                Обратитесь к источнику: <a href="https://www.consultant.ru/document/cons_doc_LAW_144625/" target="_blank" style="color: #b39ddb;">${task.source_ref}</a>
            </p>
        `;
        showToast('Ответ неверный. Попробуйте еще раз или воспользуйтесь подсказкой.', 'error');
    }

    // Refresh sidebar menu checkmarks
    state.tasks = await apiGet(`/api/cases/${state.currentCaseId}/tasks?user_id=${state.user.id}`);
    renderStepsMenu();
}

// Manager Dashboard Controller
async function loadManagerDashboard() {
    const emps = await apiGet('/api/manager/employees');
    const tbody = document.getElementById('manager-employee-list');
    tbody.innerHTML = '';

    emps.forEach(emp => {
        const row = document.createElement('tr');

        // Autonomy dot class
        let autonomyClass = 'low';
        if (emp.autonomy_index >= 80) autonomyClass = 'high';
        else if (emp.autonomy_index >= 50) autonomyClass = 'med';

        // Errors html
        const errorsHtml = emp.error_logs.map(err => {
            return `<span class="error-tag">${err.source} (${err.count} ош.)</span>`;
        }).join('') || '<span style="color: var(--success); font-weight: 500;">Ошибок нет</span>';

        const timeMin = Math.round(emp.time_spent / 60);

        row.innerHTML = `
            <td style="font-weight: 500;">${emp.full_name}</td>
            <td><span class="badge badge-${emp.grade.toLowerCase()}">${emp.grade}</span></td>
            <td>${emp.department || '—'}</td>
            <td>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <div class="progress-bar-outer" style="width: 80px; margin-top: 0; background: rgba(255,255,255,0.05);">
                        <div class="progress-bar-inner" style="width: ${emp.progress}%;"></div>
                    </div>
                    <span>${emp.progress}%</span>
                </div>
            </td>
            <td>
                <div class="autonomy-gauge">
                    <span class="autonomy-dot ${autonomyClass}"></span>
                    <strong>${emp.autonomy_index}%</strong>
                </div>
            </td>
            <td style="max-width: 320px;">${errorsHtml}</td>
            <td style="color: var(--text-muted);">${timeMin} мин</td>
        `;
        tbody.appendChild(row);
    });

    // Load lists for Case Assignment Form
    const assignEmpSelect = document.getElementById('assign-employee');
    assignEmpSelect.innerHTML = '<option value="">Выберите кандидата...</option>';
    emps.forEach(emp => {
        assignEmpSelect.innerHTML += `<option value="${emp.id}">${emp.full_name} (${emp.grade})</option>`;
    });

    const cases = await apiGet(`/api/cases?user_id=${state.user.id}`);
    const assignCaseSelect = document.getElementById('assign-case');
    assignCaseSelect.innerHTML = '<option value="">Выберите кейс...</option>';
    cases.forEach(c => {
        assignCaseSelect.innerHTML += `<option value="${c.id}">${c.title} (${c.grade})</option>`;
    });
}

// Assignment Form submit
document.getElementById('assign-case-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const employeeId = parseInt(document.getElementById('assign-employee').value);
    const caseId = parseInt(document.getElementById('assign-case').value);

    const res = await apiPost('/api/manager/assign', {
        employee_id: employeeId,
        case_id: caseId,
        manager_id: state.user.id
    });

    if (res.status === 'success') {
        showToast('Кейс успешно назначен кандидату!', 'success');
        loadManagerDashboard();
    } else if (res.status === 'already_assigned') {
        showToast('Этот кейс уже назначен данному кандидату.', 'warning');
    }
});

// Back to dashboard
document.getElementById('btn-back-dashboard').onclick = () => {
    navigateTo('#/dashboard');
};

// --- SIMULATED WINDOW MANAGER ---
window.bringToFront = function(windowId) {
    const windows = ['window-main', 'window-consultant', 'window-bot'];
    windows.forEach(wId => {
        const win = document.getElementById(wId);
        const appIcon = document.getElementById(`taskbar-app-${wId.split('-')[1]}`);
        if (wId === windowId) {
            win.classList.add('window-active');
            win.style.zIndex = '20';
            if (appIcon) appIcon.classList.add('active');
        } else {
            win.classList.remove('window-active');
            // Main window defaults to z-index 10, others to 5
            win.style.zIndex = (wId === 'window-main') ? '10' : '5';
            if (appIcon) appIcon.classList.remove('active');
        }
    });
};

window.closeWindow = function(windowId, event) {
    if (event) event.stopPropagation();
    const win = document.getElementById(windowId);
    win.style.display = 'none';
    const appIcon = document.getElementById(`taskbar-app-${windowId.split('-')[1]}`);
    if (appIcon) appIcon.classList.remove('active');
};

window.minimizeWindow = function(windowId, event) {
    if (event) event.stopPropagation();
    const win = document.getElementById(windowId);
    win.style.display = 'none';
    const appIcon = document.getElementById(`taskbar-app-${windowId.split('-')[1]}`);
    if (appIcon) appIcon.classList.remove('active');
};

window.focusWindow = function(windowId) {
    const win = document.getElementById(windowId);
    win.style.display = 'flex';
    bringToFront(windowId);
};

window.toggleWindow = function(windowId) {
    const win = document.getElementById(windowId);
    const isVisible = win.style.display === 'flex';
    const isActive = win.classList.contains('window-active');
    
    if (isVisible && isActive) {
        minimizeWindow(windowId);
    } else {
        focusWindow(windowId);
    }
};

// --- CONSULTANT+ LEGAL DATABASE ---
const lawArticles = {
    '44-FZ': `
        <h3>Федеральный закон № 44-ФЗ "О контрактной системе..."</h3>
        <hr style="border-color:rgba(255,255,255,0.05); margin: 10px 0;">
        <div class="law-section" id="art-3" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 3. Основные понятия</strong><br>
            3) государственный или муниципальный контракт - договор, заключенный от имени Российской Федерации, субъекта РФ или муниципального образования для обеспечения государственных или муниципальных нужд.
        </div>
        <br>
        <div class="law-section" id="art-14" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 14. Применение национального режима</strong><br>
            При осуществлении закупок к товарам, происходящим из иностранного государства, применяются ограничения, запреты и условия допуска в соответствии с Постановлениями Правительства РФ (например, ПП РФ № 878 для радиоэлектронной продукции). Действует правило "Третий лишний": при наличии 2 заявок с отечественными товарами, соответствующие требованиям ТЗ, иностранные заявки отклоняются.
        </div>
        <br>
        <div class="law-section" id="art-22" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 22. Начальная (максимальная) цена контракта (НМЦК)</strong><br>
            Приоритетным методом расчета является метод сопоставимых рыночных цен (анализ рынка). Заказчик направляет не менее 3 запросов коммерческих предложений и рассчитывает цену на основе средних показателей.
        </div>
        <br>
        <div class="law-section" id="art-33" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 33. Правила описания объекта закупки (ТЗ)</strong><br>
            При составлении ТЗ заказчик указывает характеристики товара. Запрещается указывать конкретные товарные знаки без сопровождения словами "или эквивалент" (за исключением несовместимости). Требования не должны ограничивать конкуренцию.
        </div>
        <br>
        <div class="law-section" id="art-38" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 38. Контрактная служба и контрактный управляющий</strong><br>
            Заказчики, совокупный годовой объем закупок (СГОЗ) которых превышает 100 миллионов рублей, создают контрактные службы. Если СГОЗ не превышает 100 миллионов рублей, заказчик вправе назначить контрактного управляющего.
        </div>
        <br>
        <div class="law-section" id="art-48" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 48. Рассмотрение вторых частей заявок</strong><br>
            Члены комиссии рассматривают заявки участников. Заявка отклоняется, если участник не предоставил обязательные документы, предоставил недостоверные сведения, или предложенный товар подпадает под ограничения нацрежима (например, отсутствует действующая запись в ГИСП).
        </div>
        <br>
        <div class="law-section" id="art-93" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 93. Закупка у единственного поставщика</strong><br>
            Пункт 9 части 1: Закупка товаров, работ, услуг вследствие аварии, иных чрезвычайных ситуаций природного или техногенного характера, непреодолимой силы, при необходимости оказания медицинской помощи в экстренной или неотложной форме. Требуется обоснование экстренности.
        </div>
        <br>
        <div class="law-section" id="art-95" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 95. Изменение и расторжение контракта</strong><br>
            Изменение существенных условий контракта при его исполнении не допускается, за исключением случаев, предусмотренных законом (ст. 95 ч. 1). В случае просрочки исполнения обязательств начисляются пени за каждый день.
        </div>
    `,
    'GK-RF': `
        <h3>Гражданский кодекс РФ. Глава 28. Заключение договора</h3>
        <hr style="border-color:rgba(255,255,255,0.05); margin: 10px 0;">
        <div class="law-section" id="art-432" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 432. Основные положения о заключении договора</strong><br>
            Договор считается заключенным, если между сторонами достигнуто соглашение по всем существенным условиям договора (предмет, условия, названные существенными в законе).
        </div>
        <br>
        <div class="law-section" id="art-433" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 433. Момент заключения договора</strong><br>
            Договор признается заключенным в момент получения лицом, направившим оферту, ее акцепта.
        </div>
        <br>
        <div class="law-section" id="art-435" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 435. Оферта</strong><br>
            Офертой признается предложение заключить договор, адресованное конкретным лицам, содержащее существенные условия договора.
        </div>
        <br>
        <div class="law-section" id="art-438" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 438. Акцепт</strong><br>
            Акцептом признается ответ лица, которому адресована оферта, о ее принятии. Акцепт должен быть полным и безоговорочным. Молчание не является акцептом.
        </div>
    `,
    'KOAP-RF': `
        <h3>Кодекс РФ об административных правонарушениях (КоАП РФ)</h3>
        <hr style="border-color:rgba(255,255,255,0.05); margin: 10px 0;">
        <div class="law-section" id="art-koap-7301" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 7.30.1. Нарушение порядка планирования и обоснования закупок</strong><br>
            Влечет наложение административного штрафа на должностных лиц заказчика в размере от 20 000 до 50 000 рублей.
        </div>
        <br>
        <div class="law-section" id="art-koap-7302" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 7.30.2. Нарушение порядка заключения и изменения контракта</strong><br>
            Изменение существенных условий контракта с нарушением закона влечет штраф на должностных лиц в размере 20 000 рублей, на юрлиц - 200 000 рублей.
        </div>
        <br>
        <div class="law-section" id="art-koap-7303" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 7.30.3. Неверное решение по заявкам (Допуск/Отклонение)</strong><br>
            Необоснованное отклонение или необоснованный допуск заявки влечет административный штраф на членов комиссии от 5 000 до 30 000 рублей.
        </div>
        <br>
        <div class="law-section" id="art-koap-7305" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 7.30.5. Нарушение требований к описанию объекта закупки (ТЗ)</strong><br>
            Указание товарного знака без фразы "или эквивалент" либо ограничение конкуренции влечет штраф от 10 000 до 50 000 рублей.
        </div>
    `,
    'UK-RF': `
        <h3>Уголовный кодекс РФ. Преступления в сфере закупок</h3>
        <hr style="border-color:rgba(255,255,255,0.05); margin: 10px 0;">
        <div class="law-section" id="art-uk-159" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 159. Мошенничество</strong><br>
            Хищение чужого имущества путем обмана или злоупотребления доверием при исполнении госконтрактов (лишение свободы до 10 лет).
        </div>
        <br>
        <div class="law-section" id="art-uk-178" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 178. Ограничение конкуренции (Картели)</strong><br>
            Сговор на торгах (картельное соглашение), приведший к поддержанию цен на аукционах (нулевое снижение цены), влечет лишение свободы до 6 лет.
        </div>
        <br>
        <div class="law-section" id="art-uk-2004" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 200.4. Злоупотребления в сфере закупок</strong><br>
            Действия контрактного управляющего из корыстной или иной личной заинтересованности, повлекшие крупный ущерб (лишение свободы до 7 лет).
        </div>
        <br>
        <div class="law-section" id="art-uk-2005" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 200.5. Подкуп контрактного управляющего или члена комиссии</strong><br>
            Незаконная передача денег или имущества за лоббирование интересов поставщика (лишение свободы до 8 лет).
        </div>
        <br>
        <div class="law-section" id="art-uk-290" style="padding: 5px; border-radius: 4px;">
            <strong>Статья 290. Получение взятки</strong><br>
            Получение взятки должностным лицом за содействие в выигрыше тендера (лишение свободы до 15 лет).
        </div>
    `,
    'MANUAL': `
        <h3>Руководство пользователя. Государственные закупки 2.0</h3>
        <hr style="border-color:rgba(255,255,255,0.05); margin: 10px 0;">
        <div class="law-section" id="man-sec-2" style="padding: 5px; border-radius: 4px;">
            <strong>Раздел 2. Публикация извещений</strong><br>
            При заполнении формы публикации извещения необходимо указать точный код ОКПД2 товара, сумму НМЦК, рассчитать размер обеспечения (10%), а также установить сроки поставки не менее 10 рабочих дней.
        </div>
        <br>
        <div class="law-section" id="man-sec-3" style="padding: 5px; border-radius: 4px;">
            <strong>Раздел 3. Цифровой контракт и Заключение</strong><br>
            На этапе заключения контракта заказчик обязан проверить банковскую (независимую) гарантию, загруженную победителем (файл Гарантия_Победителя.pdf), и подписать контракт.
        </div>
        <br>
        <div class="law-section" id="man-sec-8" style="padding: 5px; border-radius: 4px;">
            <strong>Раздел 8. Исполнение контракта</strong><br>
            Вкладка "Исполнение" личного кабинета используется для публикации закрывающих документов: акта приемки (Акт_приемки.pdf) и платежного поручения об оплате (Платежка.pdf). Размещение производится в течение 3 рабочих дней.
        </div>
    `
};

window.loadLawArticle = function(lawCode) {
    const pane = document.getElementById('consultant-content-pane');
    pane.innerHTML = lawArticles[lawCode] || 'Раздел не найден';
    
    // Toggle active menu item styling
    const menuIds = {
        '44-FZ': 'consultant-menu-44',
        'GK-RF': 'consultant-menu-gk',
        'KOAP-RF': 'consultant-menu-koap',
        'UK-RF': 'consultant-menu-uk',
        'MANUAL': 'consultant-menu-manual'
    };
    
    Object.keys(menuIds).forEach(k => {
        const el = document.getElementById(menuIds[k]);
        if (el) {
            if (k === lawCode) el.classList.add('active');
            else el.classList.remove('active');
        }
    });
};

window.searchLawText = function() {
    const input = document.getElementById('consultant-search-input').value.toLowerCase().trim();
    if (!input) return;
    
    // Search current page content for matches
    const pane = document.getElementById('consultant-content-pane');
    const sections = pane.getElementsByClassName('law-section');
    
    let matched = false;
    for (let sec of sections) {
        if (sec.innerText.toLowerCase().includes(input)) {
            sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
            sec.style.background = 'rgba(255, 109, 0, 0.15)';
            setTimeout(() => {
                sec.style.background = 'transparent';
            }, 3000);
            matched = true;
            break;
        }
    }
    
    if (!matched) {
        // Search in all articles
        for (let key of Object.keys(lawArticles)) {
            if (lawArticles[key].toLowerCase().includes(input)) {
                loadLawArticle(key);
                setTimeout(() => searchLawText(), 200);
                return;
            }
        }
        showToast('По вашему запросу ничего не найдено.', 'warning');
    }
};

window.autoPreloadConsultant = function(ref) {
    if (!ref) return;
    const refClean = ref.toLowerCase();
    
    if (refClean.includes('ст. 33') || refClean.includes('ст. 3 ') || refClean.includes('ст. 14') || refClean.includes('ст. 22') || refClean.includes('ст. 38') || refClean.includes('ст. 48') || refClean.includes('ст. 93') || refClean.includes('ст. 95') || refClean.includes('44-фз')) {
        loadLawArticle('44-FZ');
        setTimeout(() => {
            let sectionId = '';
            if (refClean.includes('ст. 33')) sectionId = 'art-33';
            else if (refClean.includes('ст. 3 ')) sectionId = 'art-3';
            else if (refClean.includes('ст. 14')) sectionId = 'art-14';
            else if (refClean.includes('ст. 22')) sectionId = 'art-22';
            else if (refClean.includes('ст. 38')) sectionId = 'art-38';
            else if (refClean.includes('ст. 48')) sectionId = 'art-48';
            else if (refClean.includes('ст. 93')) sectionId = 'art-93';
            else if (refClean.includes('ст. 95')) sectionId = 'art-95';
            
            const el = document.getElementById(sectionId);
            if (el) {
                el.scrollIntoView({ behavior: 'auto', block: 'center' });
                el.style.background = 'rgba(255, 109, 0, 0.1)';
                setTimeout(() => el.style.background = 'transparent', 2500);
            }
        }, 100);
    } else if (refClean.includes('гк') || refClean.includes('гражданск') || refClean.includes('28')) {
        loadLawArticle('GK-RF');
    } else if (refClean.includes('коап')) {
        loadLawArticle('KOAP-RF');
    } else if (refClean.includes('ук')) {
        loadLawArticle('UK-RF');
    } else if (refClean.includes('руковод')) {
        loadLawArticle('MANUAL');
    }
};

// --- CHAT BOT LOGIC ---
window.sendBotQuery = async function() {
    const input = document.getElementById('bot-chat-input');
    const query = input.value.trim();
    if (!query) return;

    const history = document.getElementById('bot-chat-history');
    
    // Append user message
    const userBubble = document.createElement('div');
    userBubble.className = 'dialogue-bubble user';
    userBubble.innerText = query;
    history.appendChild(userBubble);
    
    input.value = '';
    history.scrollTop = history.scrollHeight;
    
    // Append thinking bubble
    const thinkingBubble = document.createElement('div');
    thinkingBubble.className = 'dialogue-bubble system';
    thinkingBubble.innerHTML = '<em>Наставник думает...</em>';
    history.appendChild(thinkingBubble);
    history.scrollTop = history.scrollHeight;
    
    try {
        const response = await fetch('/api/bot/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ query: query })
        });
        
        const data = await response.json();
        thinkingBubble.remove();
        
        const botBubble = document.createElement('div');
        botBubble.className = 'dialogue-bubble system';
        
        let formattedAnswer = data.answer.replace(/\n/g, '<br>');
        botBubble.innerHTML = `
            <strong>Рекомендация наставника:</strong>
            <div class="bot-quote-block">"${formattedAnswer}"</div>
            <span class="bot-source-tag">Источник: ${data.source}</span>
        `;
        history.appendChild(botBubble);
        history.scrollTop = history.scrollHeight;
    } catch (err) {
        thinkingBubble.remove();
        const errBubble = document.createElement('div');
        errBubble.className = 'dialogue-bubble system';
        errBubble.style.color = 'var(--error)';
        errBubble.innerHTML = '⚠️ Не удалось связаться с базой знаний. Убедитесь, что сервер симулятора запущен.';
        history.appendChild(errBubble);
        history.scrollTop = history.scrollHeight;
    }
};

// Initial routing setup
window.addEventListener('hashchange', handleRoute);
window.addEventListener('DOMContentLoaded', handleRoute);
