(function() {
    'use strict';

    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    if (!user || user.role !== 'admin') { location.href = 'index.html'; return; }

    const $  = s => document.querySelector(s);
    const escapeHtml = s => String(s)
        .replace(/&/g,'&amp;').replace(/</g,'&lt;')
        .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    
    let teachersData = [];
    let groupsData   = [];
    let currentGroupName = null;
    let recentActions = [];

    let selectedStudentId = null;
    let selectedStudentLogin = null;
    let passwordsToDownload = []; 
    let selectedTeacherId = null;
    let selectedTeacherName = null;

    // Генерация случайного пароля (Временно)
    function generateRandomPassword() {
        const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let pass = '';
        for (let i = 0; i < 8; i++) pass += chars.charAt(Math.floor(Math.random() * chars.length));
        return pass;
    }

    function showGeneratedPasswordsModal(data) {
        passwordsToDownload = data;
        const listEl = $('#generatedPasswordsList');
        
        listEl.innerHTML = data.map(item => 
            `<div>${escapeHtml(item.login)} — <strong>${escapeHtml(item.password)}</strong></div>`
        ).join('');
        
        $('#generatedPasswordsModal').classList.add('visible');
    }

    window.closeGeneratedPasswordsModal = () => {
        $('#generatedPasswordsModal').classList.remove('visible');
        passwordsToDownload = [];
    };

    // Скачивание файла
    window.downloadPasswords = (format) => {
        if (!passwordsToDownload.length) return;
        let content = '';
        let mimeType = 'text/plain';
        let filename = 'passwords.txt';

        if (format === 'csv') {
            content = 'Логин,Пароль\n' + passwordsToDownload.map(i => `${i.login},${i.password}`).join('\n');
            mimeType = 'text/csv;charset=utf-8;';
            filename = 'passwords.csv';
        } else {
            content = passwordsToDownload.map(i => `${i.login} - ${i.password}`).join('\n');
        }

        const blob = new Blob(["\uFEFF" + content], { type: mimeType });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        URL.revokeObjectURL(link.href);
    };

    function showToast(message, type = 'info') {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            document.body.appendChild(container);
        }
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.classList.add('toast-hide');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // ---------- Утилиты ----------
    function plural(n, one, few, many) {
        const m10 = n % 10, m100 = n % 100;
        if (m10 === 1 && m100 !== 11) return one;
        if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
        return many;
    }

    function logAction(type, title, subtitle) {
        recentActions.unshift({ type, title, subtitle: subtitle || '' });
        recentActions = recentActions.slice(0, 10);
        renderRecentActions();
    }

    function renderRecentActions() {
        const wrap = $('#recent-actions');
        if (!wrap) return;
        if (!recentActions.length) {
            wrap.innerHTML = '<div class="text-xs text-gray-400 px-1">Пока нет действий</div>';
            return;
        }
        const icons = {
            add:    { sym:'+', cls:'text-green-500' },
            edit:   { sym:'✎', cls:'text-blue-500' },
            delete: { sym:'−', cls:'text-red-500' }
        };
        wrap.innerHTML = '';
        recentActions.forEach(a => {
            const ic = icons[a.type] || icons.edit;

            const container = document.createElement('div');
            container.className = 'flex items-start gap-2';

            const iconSpan = document.createElement('span');
            iconSpan.className = ic.cls + ' mt-0.5 text-base';
            iconSpan.textContent = ic.sym;

            const textWrap = document.createElement('div');
            textWrap.className = 'min-w-0';

            const titleP = document.createElement('p');
            titleP.className = 'font-medium text-gray-800 truncate';
            titleP.textContent = a.title;

            textWrap.appendChild(titleP);

            if (a.subtitle) {
                const subP = document.createElement('p');
                subP.className = 'text-gray-400 text-xs truncate';
                subP.textContent = a.subtitle;
                textWrap.appendChild(subP);
            }

            container.appendChild(iconSpan);
            container.appendChild(textWrap);
            wrap.appendChild(container);
        });
    }

    // ---------- Вкладки ----------
    window.switchTab = function(tabId) {
        document.querySelectorAll('.tab-content').forEach(el => {
            el.classList.add('hidden'); el.classList.remove('block');
        });
        const target = document.getElementById('tab-' + tabId);
        if (target) { target.classList.remove('hidden'); target.classList.add('block'); }

        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('bg-primary','text-white','shadow-md');
            btn.classList.add('text-gray-700','hover:bg-white/50');
        });
        const active = document.getElementById('btn-' + tabId);
        if (active) {
            active.classList.remove('text-gray-700','hover:bg-white/50');
            active.classList.add('bg-primary','text-white','shadow-md');
        }

        if (tabId === 'groups')    renderGroupsTable();
        if (tabId === 'users')     renderTeachersTable();
        if (tabId === 'dashboard') loadStats();
    };

    // ---------- Дашборд ----------
    async function loadStats() {
        try {
            const res = await fetch('/api/admin/stats');
            const s = await res.json();
            $('#stat-students').textContent = s.students;
            $('#stat-groups').textContent   = s.groups;
            $('#stat-teachers').textContent = s.teachers;
        } catch (e) {}
    }

    // ---------- Учебные группы ----------
    async function loadStudyGroups() {
        try {
            const res = await fetch('/api/admin/study-groups');
            groupsData = await res.json();
        } catch (e) { groupsData = []; }
    }

    function renderGroupsTable() {
        const tbody = $('#groups-table-body');
        const count = $('#groups-count');
        tbody.innerHTML = '';

        const q = ($('#group-search').value || '').toLowerCase();
        const filtered = groupsData.filter(g => !q || g.name.toLowerCase().includes(q));

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="3" class="p-6 text-center text-gray-400 text-sm">Групп нет</td></tr>';
        } else {
            filtered.forEach(g => {
                const tr = document.createElement('tr');
                tr.className = 'border-b border-white/30 hover:bg-white/40 transition-colors cursor-pointer';

                const td1 = document.createElement('td');
                td1.className = 'p-4 font-medium text-primary';
                td1.textContent = g.name;

                const td2 = document.createElement('td');
                td2.className = 'p-4 text-green-700 text-center';
                td2.textContent = g.studentsCount + ' ' + plural(g.studentsCount, 'студент', 'студента', 'студентов');

                const td3 = document.createElement('td');
                td3.className = 'p-4 text-center';
                
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'text-red-500 hover:text-red-700 text-sm font-medium transition-colors';
                delBtn.innerHTML = '<i class="ph ph-trash text-lg align-middle mr-1"></i> Удалить';
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    deleteGroupFromTable(g.name);
                });
                td3.appendChild(delBtn);

                tr.appendChild(td1);
                tr.appendChild(td2);
                tr.appendChild(td3);

                tr.addEventListener('click', () => openGroupEdit(g.name));
                tbody.appendChild(tr);
            });
        }
        count.textContent = filtered.length + ' ' +
            plural(filtered.length, 'группа', 'группы', 'групп');
    }

    async function openGroupEdit(name) {
        currentGroupName = name;
        $('#edit-group-name').textContent = name;
        $('#edit-group-input').value = name;
        
        $('#edit-group-input').classList.remove('input-error');
        $('#editGroupError').classList.add('hidden');
        $('#editGroupError').textContent = '';

        let students = [];
        try {
            const res = await fetch('/api/admin/study-groups/' + encodeURIComponent(name) + '/students');
            students = await res.json();
        } catch (e) {}

        const tbody = $('#students-table-body');
        tbody.innerHTML = '';

        if (!students.length) {
            tbody.innerHTML = '<tr><td colspan="4" class="p-6 text-center text-gray-400 text-sm">В группе нет студентов</td></tr>';
        } else {
            students.forEach(s => {
                const tr = document.createElement('tr');
                tr.className = 'border-b border-white/30 hover:bg-white/40 transition-colors';

                tr.innerHTML =
                    '<td class="p-4 font-medium text-gray-800"></td>' +
                    '<td class="p-4 text-gray-600 text-center"></td>' +
                    '<td class="p-4 text-gray-600 text-center"></td>' +
                    '<td class="p-4 flex items-center justify-center gap-4"></td>';

                const cells = tr.querySelectorAll('td');

                cells[0].textContent = s.fullName || '—';
                cells[1].textContent = s.login || '—';

                const resetBtn = document.createElement('button');
                resetBtn.type = 'button';
                resetBtn.className = 'text-primary hover:text-primary-hover text-xs font-medium border border-primary/30 rounded px-2 py-1';
                resetBtn.textContent = 'Сбросить';
                resetBtn.addEventListener('click', () => {
                    selectedStudentId = s.idUser;
                    selectedStudentLogin = s.login;
                    $('#resetStudentName').textContent = s.fullName || s.login;
                    $('#resetStudentPasswordModal').classList.add('visible');
                });
                cells[2].appendChild(resetBtn);
                
                // Кнопка редактирования для студента
                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'text-primary hover:text-primary-hover text-sm font-medium transition-colors flex items-center gap-1';
                editBtn.innerHTML = '<i class="ph ph-pencil-simple text-lg"></i> Редактировать';
                editBtn.addEventListener('click', () => {
                    openEditUserModal(s.idUser, 'student', s.fullName, s.login, currentGroupName);
                });
                cells[3].appendChild(editBtn);

                // Кнопка удаления
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'text-red-500 hover:text-red-700 text-sm font-medium transition-colors flex items-center gap-1';
                delBtn.innerHTML = '<i class="ph ph-trash text-lg"></i> Удалить';
                delBtn.addEventListener('click', () => removeStudent(s.idUser, s.fullName));
                cells[3].appendChild(delBtn);

                tbody.appendChild(tr);
            });
        }

        $('#students-count').textContent = students.length + ' ' +
            plural(students.length, 'студент', 'студента', 'студентов');

        switchTab('edit-group');
    }

    async function removeStudent(idUser, studentName) {
        if (!confirm('Удалить студента из системы?')) return;
        try {
            const res = await fetch('/api/admin/users/' + idUser, { method: 'DELETE' });
            if (!res.ok) {
                showToast('Не удалось удалить студента. Ошибка сервера.', 'error');
                return;
            }
            logAction('delete', 'Удалён студент', studentName || '');
            await loadStudyGroups();
            if (currentGroupName) openGroupEdit(currentGroupName);
            loadStats();
            showToast('Студент успешно удален', 'info');
        } catch (e) {
            showToast('Ошибка соединения', 'error');
        }
    }

    async function deleteGroupFromTable(groupName) {
        if (!confirm(`Удалить группу «${groupName}» и всех её студентов? Это действие нельзя отменить.`)) return;

        try {
            const res = await fetch('/api/admin/study-groups/' + encodeURIComponent(groupName) + '/students');
            const students = await res.json();

            for (const s of students) {
                await fetch('/api/admin/users/' + s.idUser, { method: 'DELETE' });
            }

            logAction('delete', 'Удалена группа', groupName);
            showToast('Группа успешно удалена', 'info');
            
            await loadStudyGroups();
            renderGroupsTable();
            loadStats();
        } catch (e) {
            showToast('Ошибка при удалении группы. Проверьте соединение.', 'error');
        }
    }

    window.deleteCurrentGroup = async function() {
        if (!currentGroupName) return;
        const tbody = $('#students-table-body');
        const countText = $('#students-count').textContent;
        if (countText.startsWith('0 ')) {
            showToast('Нельзя удалить пустую группу (в ней нет студентов)', 'info');
            return;
        }
        if (!confirm('Удалить группу «' + currentGroupName + '» и всех её студентов?')) return;

        try {
            const res = await fetch('/api/admin/study-groups/' + encodeURIComponent(currentGroupName) + '/students');
            const students = await res.json();
            for (const s of students) {
                await fetch('/api/admin/users/' + s.idUser, { method: 'DELETE' });
            }
            logAction('delete', 'Удалена группа', currentGroupName);
            currentGroupName = null;
            await loadStudyGroups();
            switchTab('groups');
            loadStats();
        } catch (e) {}
    };

   window.saveAndReturn = async function() {
        const inputEl = $('#edit-group-input');
        const errorEl = $('#editGroupError');
        let newName = inputEl.value.trim().toUpperCase();
        
        inputEl.classList.remove('input-error');
        errorEl.classList.add('hidden');
        errorEl.textContent = '';

        if (!newName) {
            inputEl.classList.add('input-error');
            errorEl.textContent = 'Название группы не может быть пустым.';
            errorEl.classList.remove('hidden');
            return;
        }

        if (currentGroupName && newName !== currentGroupName) {
            
            if (!/^[А-Я]{3}-[0-9]{2}-[0-9]{2}$/.test(newName)) {
                inputEl.classList.add('input-error');
                errorEl.textContent = 'Неверный формат. Группа должна быть в формате: ИДБ-24-19';
                errorEl.classList.remove('hidden');
                return; 
            }

            try {
                const res = await fetch(`/api/admin/study-groups/${encodeURIComponent(currentGroupName)}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ NewName: newName })
                });

                if (!res.ok) {
                    const errJson = await res.json();
                    inputEl.classList.add('input-error');
                    errorEl.textContent = errJson.error || 'Не удалось изменить группу на сервере.';
                    errorEl.classList.remove('hidden');
                    return;
                }

                showToast('Группа успешно изменена', 'info');
                logAction('edit', 'Изменена группа', currentGroupName + ' → ' + newName);
                currentGroupName = newName;
                
            } catch (e) {
                inputEl.classList.add('input-error');
                errorEl.textContent = 'Ошибка соединения с сервером.';
                errorEl.classList.remove('hidden');
                return;
            }
        }
        
        await loadStudyGroups();
        switchTab('groups');
    };

    // ---------- Преподаватели ----------
    async function loadTeachers() {
        try {
            const res = await fetch('/api/admin/users?role=teacher');
            teachersData = await res.json();
        } catch (e) { teachersData = []; }
    }

    function renderTeachersTable() {
        const tbody = $('#teachers-table-body');
        const count = $('#teachers-count');
        if (!tbody) return;
        tbody.innerHTML = '';

        const q = ($('#teacher-search').value || '').toLowerCase();
        const filtered = teachersData.filter(t => {
            if (!q) return true;
            return (t.fullName || '').toLowerCase().includes(q) ||
                (t.login    || '').toLowerCase().includes(q);
        });

        if (!filtered.length) {
            tbody.innerHTML = '<tr><td colspan="4" class="p-6 text-center text-gray-400 text-sm">Преподаватели не найдены</td></tr>';
        } else {
            filtered.forEach(t => {
                const tr = document.createElement('tr');
                tr.className = 'border-b border-white/30 hover:bg-white/40 transition-colors';

                tr.innerHTML =
                    '<td class="p-4 font-medium text-gray-800"></td>' +
                    '<td class="p-4 text-gray-600 text-center"></td>' +
                    '<td class="p-4 text-gray-600 text-center"></td>' +
                    '<td class="p-4 flex items-center justify-center gap-4"></td>';

                const cells = tr.querySelectorAll('td');

                cells[0].textContent = t.fullName || '—';
                cells[1].textContent = t.login || '—';

                const changeBtn = document.createElement('button');
                changeBtn.type = 'button';
                changeBtn.className = 'text-primary hover:text-primary-hover text-xs font-medium border border-primary/30 rounded px-2 py-1';
                changeBtn.textContent = 'Изменить';
                changeBtn.addEventListener('click', () => {
                    selectedTeacherId = t.idUser;
                    selectedTeacherName = t.fullName;
                    $('#changePassTeacherName').textContent = t.fullName;
                    $('#newTeacherPassword').value = '';
                    $('#changeTeacherPasswordModal').classList.add('visible');
                });
                cells[2].appendChild(changeBtn);

                // Кнопка редактирования для препода
                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'text-primary hover:text-primary-hover text-sm font-medium transition-colors flex items-center gap-1';
                editBtn.innerHTML = '<i class="ph ph-pencil-simple text-lg"></i> Редактировать';
                editBtn.addEventListener('click', () => {
                    openEditUserModal(t.idUser, 'teacher', t.fullName, t.login, null);
                });
                cells[3].appendChild(editBtn);

                // Кнопка удаления
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'text-red-500 hover:text-red-700 text-sm font-medium transition-colors flex items-center gap-1';
                delBtn.innerHTML = '<i class="ph ph-trash text-lg"></i> Удалить';
                delBtn.addEventListener('click', () => removeTeacher(t.idUser, t.fullName));
                cells[3].appendChild(delBtn);

                tbody.appendChild(tr);
            });
        }

        count.textContent = filtered.length + ' ' +
            plural(filtered.length, 'преподаватель', 'преподавателя', 'преподавателей');
    }

    async function removeTeacher(id, name) {
        if (!confirm('Удалить преподавателя «' + (name || '') + '»?')) return;
        try {
            const res = await fetch('/api/admin/users/' + id, { method: 'DELETE' });
            if (!res.ok) {
                console.error('Ошибка при удалении:', res.status);
                alert('Не удалось удалить преподавателя. Ошибка сервера.');
                return;
            }
            logAction('delete', 'Удалён преподаватель', name || '');
            await loadTeachers();
            renderTeachersTable();
            loadStats();
        } catch (e) {
            console.error(e);
            alert('Ошибка соединения');
        }
    }

    // ---------- Модалка: добавить преподавателя ---------- 
    function showAddTeacherError(message) {
        const el = $('#addTeacherError');
        if (!el) return;
        el.textContent = message;
        el.classList.remove('hidden');
    }

    function hideAddTeacherError() {
        const el = $('#addTeacherError');
        if (!el) return;
        el.textContent = '';
        el.classList.add('hidden');
    }
    
    $('#addTeacherBtn').addEventListener('click', () => {
        $('#teacherName').value = '';
        $('#teacherLogin').value = '';
        $('#teacherPassword').value = '';
        $('#teacherDept').value = '';
        hideAddTeacherError();
        $('#addTeacherModal').classList.add('visible');
        setTimeout(() => $('#teacherName').focus(), 50);
    });
    window.closeAddTeacherModal = () => $('#addTeacherModal').classList.remove('visible');
    
    window.submitAddTeacher = async function() {
        const fullName = $('#teacherName').value.trim();
        const login    = $('#teacherLogin').value.trim();
        const password = $('#teacherPassword').value.trim();
        const dept     = $('#teacherDept').value.trim();

        hideAddTeacherError();

        // Валидация ФИО
        if (!fullName) { $('#teacherName').focus(); showAddTeacherError('Укажите ФИО.'); return; }
        if (fullName.split(/\s+/).length < 2) { $('#teacherName').focus(); showAddTeacherError('ФИО должно содержать минимум имя и фамилию.'); return; }
        if (!/^[А-Яа-яЁёA-Za-z\s\-]+$/.test(fullName)) { $('#teacherName').focus(); showAddTeacherError('ФИО может содержать только буквы, пробелы и дефисы.'); return; }

        // Валидация логина
        if (!login) { $('#teacherLogin').focus(); showAddTeacherError('Укажите логин.'); return; }
        if (!/^[a-zA-Z0-9]{3,20}$/.test(login)) { $('#teacherLogin').focus(); showAddTeacherError('Логин: 3-20 символов, только латиница и цифры, без пробелов.'); return; }

        // Валидация пароля
        if (!password) { $('#teacherPassword').focus(); showAddTeacherError('Укажите пароль.'); return; }
        if (password.length < 4) { $('#teacherPassword').focus(); showAddTeacherError('Пароль должен содержать минимум 4 символа.'); return; }
        if (/\s/.test(password)) { $('#teacherPassword').focus(); showAddTeacherError('Пароль не должен содержать пробелов.'); return; }

        // Валидация кафедры
        if (dept && dept.length > 100) { $('#teacherDept').focus(); showAddTeacherError('Название кафедры слишком длинное (макс. 100 символов).'); return; }

        try {
            const res = await fetch('/api/admin/users', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    login:      login,
                    password:   password,
                    fullName:   fullName,
                    studyGroup: null,
                    role:       'teacher'
                })
            });

            if (!res.ok) {
                let msg = 'Не удалось добавить преподавателя';
                try {
                    const err = await res.json();
                    if (err && err.error) msg = err.error;
                } catch (e) {}
                showAddTeacherError(msg);
                return;
            }

            $('#addTeacherModal').classList.remove('visible');
            await loadTeachers();
            renderTeachersTable();
            loadStats();
            logAction('add', 'Создан преподаватель', fullName + ' (логин: ' + login + ')');
        } catch (e) {
            showAddTeacherError('Ошибка соединения с сервером');
        }
    };

    ['#teacherName', '#teacherLogin', '#teacherPassword'].forEach(sel => {
        const el = $(sel);
        if (el) el.addEventListener('input', hideAddTeacherError);
    });

        // ---------- Импорт группы ----------
    let parsedExcelData = [];

    window.closeImportGroupModal = () => {
        $('#importGroupModal').classList.remove('visible');
        $('#excelFileInput').value = '';
        $('#importPreview').classList.add('hidden');
        $('#importPreview').innerHTML = '';
        $('#importError').classList.add('hidden');
        $('#submitImportBtn').disabled = true;
        parsedExcelData = [];
    };

    if ($('#importGroupBtn')) {
        $('#importGroupBtn').addEventListener('click', () => $('#importGroupModal').classList.add('visible'));
    }

    $('#excelFileInput').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const errorEl = $('#importError');
        const previewEl = $('#importPreview');
        const submitBtn = $('#submitImportBtn');
        
        errorEl.classList.add('hidden');
        previewEl.classList.add('hidden');
        submitBtn.disabled = true;
        parsedExcelData = [];

        try {
            const usersRes = await fetch('/api/admin/users');
            const allUsers = await usersRes.json();
            const existingLogins = new Set(allUsers.map(u => u.login.toLowerCase()));

            const data = await file.arrayBuffer();
            const workbook = XLSX.read(data);
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const json = XLSX.utils.sheet_to_json(worksheet);
            
            if (!json.length) throw new Error('Файл пуст');

            const validUsers = [];
            const seenLogins = new Set();
            const errorMessages = [];

            json.forEach((row, index) => {
                const fullName = row['ФИО'] || row['ФИО '] || row['fullName'];
                const login = String(row['Номер студенческого'] || row['Студенческий'] || row['login'] || '').trim();
                const studyGroup = row['Группа'] || row['studyGroup'] || null;

                const cleanFullName = String(fullName || '').trim();

                if (!cleanFullName || !login) {
                    errorMessages.push(`Строка ${index + 2}: Не указано ФИО или Номер студенческого`);
                    return; 
                }

                if (!/^[А-Яа-яЁёA-Za-z\s\-]+$/.test(cleanFullName)) {
                    errorMessages.push(`Строка ${index + 2}: ФИО "${cleanFullName}" содержит цифры или недопустимые символы`);
                    return;
                }

                if (login.length > 6) {
                    errorMessages.push(`Строка ${index + 2}: Номер студенческого "${login}" длиннее 6 символов`);
                    return;
                }

                if (seenLogins.has(login)) {
                    errorMessages.push(`Строка ${index + 2}: Дубликат студенческого "${login}" внутри файла`);
                    return; 
                }

                if (existingLogins.has(login.toLowerCase())) {
                    errorMessages.push(`Строка ${index + 2}: Номер "${login}" уже занят в системе`);
                    return;
                }

                seenLogins.add(login);

                let cleanGroup = null;
                if (studyGroup) {
                    cleanGroup = String(studyGroup).trim().toUpperCase(); 
                    if (cleanGroup === '') {
                        cleanGroup = null;
                    } 
                    else if (cleanGroup.length > 9) {
                        errorMessages.push(`Строка ${index + 2}: Группа "${cleanGroup}" длиннее 9 символов`);
                        return; 
                    }
                    else if (!/^[А-Я]{3}-[0-9]{2}-[0-9]{2}$/.test(cleanGroup)) {
                        errorMessages.push(`Строка ${index + 2}: Группа "${cleanGroup}" не соответствует формату (напр. ИДБ-24-19)`);
                        return;
                    }
                }

                validUsers.push({
                    fullName: cleanFullName,
                    login: login,
                    password: generateRandomPassword(),
                    studyGroup: cleanGroup,
                    role: 'student'
                });
            });

            if (validUsers.length === 0 && errorMessages.length === 0) {
                throw new Error('Не найдено валидных строк.');
            }

            parsedExcelData = validUsers;

            let previewHTML = `
                <div class="font-bold mb-1 text-green-700">Готово к импорту: ${validUsers.length} ${plural(validUsers.length, 'студент', 'студента', 'студентов')}.</div>
            `;
            
            if (errorMessages.length > 0) {
                previewHTML += `<div class="text-red-500 mb-2 font-bold">Найдены ошибки (${errorMessages.length}):</div>`;
                previewHTML += `<ul class="list-disc pl-4 mt-1 space-y-1 text-red-600 mb-3">`;
                errorMessages.slice(0, 10).forEach(msg => {
                    previewHTML += `<li>${escapeHtml(msg)}</li>`;
                });
                if (errorMessages.length > 10) {
                    previewHTML += `<li>...и еще ${errorMessages.length - 10} ошибок</li>`;
                }
                previewHTML += `</ul>`;
            }

            if (validUsers.length > 0) {
                previewHTML += `<div class="text-gray-500 mt-2 border-t border-gray-200 pt-2">Валидные данные:</div>`;
                previewHTML += `<ul class="list-disc pl-4 mt-1 space-y-0.5">`;
                previewHTML += validUsers.slice(0, 5).map(u => `<li>${escapeHtml(u.fullName)} (${escapeHtml(u.login)}) — ${escapeHtml(u.studyGroup || 'Без группы')}</li>`).join('');
                previewHTML += `</ul>`;
            }

            previewEl.innerHTML = previewHTML;
            previewEl.classList.remove('hidden');
            
            if (validUsers.length > 0) {
                submitBtn.disabled = false;
                submitBtn.textContent = `Создать ${validUsers.length} студентов`;
            }

        } catch (err) {
            errorEl.textContent = err.message || 'Ошибка при чтении файла.';
            errorEl.classList.remove('hidden');
        }
    });

    
    $('#submitImportBtn').addEventListener('click', async function() {
        if (!parsedExcelData.length) return;

        const btn = this;
        const originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Загрузка...';
        
        let successCount = 0;
        let failCount = 0;
        let newPasswords = [];
        const serverErrors = [];

        for (const userData of parsedExcelData) {
            try {
                const res = await fetch('/api/admin/users', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(userData)
                });
                
                if (res.ok) {
                    successCount++;
                    newPasswords.push({ login: userData.login, password: userData.password });
                } else {
                    failCount++;
                    serverErrors.push(`Логин "${userData.login}": Ошибка сервера`);
                }
            } catch (e) {
                failCount++;
                serverErrors.push(`Логин "${userData.login}": Ошибка соединения`);
            }
        }

        closeImportGroupModal();
        
        if (successCount > 0) {
            logAction('add', 'Импорт студентов', `Добавлено: ${successCount} чел.`);
        }
        
        if (newPasswords.length > 0) {
            showGeneratedPasswordsModal(newPasswords);
        }

        await loadStudyGroups();
        renderGroupsTable();
        loadStats();
        
        btn.textContent = originalText;
        btn.disabled = false;
    });

    // ---------- Поиск ----------
    $('#group-search').addEventListener('input', renderGroupsTable);
    $('#teacher-search').addEventListener('input', renderTeachersTable);

    // ---------- Выход ----------
    document.querySelectorAll('a[href="index.html"]').forEach(a => {
        a.addEventListener('click', () => localStorage.removeItem('currentUser'));
    });

    // ---------- Модалка группы ----------
    window.closeAddGroupModal = () => {
        const m = $('#addGroupModal');
        if (m) m.classList.remove('visible');
    };

    // ---------- Старт ----------
    (async function init() {
        renderRecentActions();
        await Promise.all([loadStats(), loadStudyGroups(), loadTeachers()]);
        switchTab('dashboard');
    })();


    window.closeChangeTeacherPasswordModal = () => $('#changeTeacherPasswordModal').classList.remove('visible');

    window.submitTeacherPasswordChange = async () => {
        const newPass = $('#newTeacherPassword').value.trim();
        if (newPass.length < 4) {
            showToast('Пароль должен быть не менее 4 символов', 'error');
            return;
        }
        
        try {
            const res = await fetch(`/api/admin/users/${selectedTeacherId}/password`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ NewPassword: newPass })
            });

            if (!res.ok) {
                showToast('Не удалось изменить пароль', 'error');
                return;
            }

            closeChangeTeacherPasswordModal();
            showToast('Пароль успешно изменен', 'info');
            logAction('edit', 'Изменен пароль', `Преподаватель: ${selectedTeacherName}`);
        } catch (e) {
            showToast('Ошибка соединения с сервером', 'error');
        }
    };


    window.closeResetStudentPasswordModal = () => {
        $('#resetStudentPasswordModal').classList.remove('visible');
        selectedStudentId = null;
        selectedStudentLogin = null;
    };

    window.confirmResetStudentPassword = async () => {
        if (!selectedStudentId) return;

        const newPass = generateRandomPassword();

        try {
            const res = await fetch(`/api/admin/users/${selectedStudentId}/password`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ NewPassword: newPass })
            });

            if (!res.ok) {
                showToast('Не удалось сбросить пароль на сервере', 'error');
                return;
            }

            closeResetStudentPasswordModal();
            showGeneratedPasswordsModal([{ login: selectedStudentLogin, password: newPass }]);
            logAction('edit', 'Сброшен пароль', `Студент: ${selectedStudentLogin}`);

        } catch (e) {
            showToast('Ошибка соединения с сервером', 'error');
        }
    };

    // ---------- РЕДАКТИРОВАНИЕ ПОЛЬЗОВАТЕЛЯ ----------
     window.openEditUserModal = (id, role, fullName, login, studyGroup) => {
        $('#editUserId').value = id;
        $('#editUserRole').value = role;
        $('#editFullName').value = fullName || '';
        $('#editLogin').value = login || '';
        $('#editUserError').classList.add('hidden');

        if (role === 'student') {
            $('#editStudentGroupBlock').classList.remove('hidden');
            $('#editStudyGroup').value = studyGroup || '';
        } else {
            $('#editStudentGroupBlock').classList.add('hidden');
        }

        $('#editUserModal').classList.add('visible');
    };

    window.closeEditUserModal = () => {
        $('#editUserModal').classList.remove('visible');
    };

    window.submitEditUser = async () => {
        const id = $('#editUserId').value;
        const role = $('#editUserRole').value;
        const fullName = $('#editFullName').value.trim();
        const login = $('#editLogin').value.trim();
        const errorEl = $('#editUserError');
        
        errorEl.classList.add('hidden');

        // Валидация
        if (!fullName) {
            errorEl.textContent = 'Укажите ФИО.';
            errorEl.classList.remove('hidden');
            return;
        }
        if (!/^[А-Яа-яЁёA-Za-z\s\-]+$/.test(fullName)) {
            errorEl.textContent = 'ФИО может содержать только буквы, пробелы и дефисы.';
            errorEl.classList.remove('hidden');
            return;
        }
        if (!login) {
            errorEl.textContent = 'Укажите логин.';
            errorEl.classList.remove('hidden');
            return;
        }

        if (!/^[a-zA-Z0-9]{3,20}$/.test(login)) {
            errorEl.textContent = 'Логин: 3-20 символов, только латиница и цифры, без пробелов и спецсимволов.';
            errorEl.classList.remove('hidden');
            return;
        }

        const payload = { FullName: fullName, Login: login, StudyGroup: null, Password: null };

        if (role === 'student') {
            let group = $('#editStudyGroup').value.trim().toUpperCase();
            
            if (!group) {
                errorEl.textContent = 'Поле "Группа" обязательно для заполнения. Студент не может быть без группы.';
                errorEl.classList.remove('hidden');
                return;
            }

            if (!/^[А-Я]{3}-[0-9]{2}-[0-9]{2}$/.test(group)) {
                errorEl.textContent = 'Группа должна быть в формате (напр. ИДБ-24-19).';
                errorEl.classList.remove('hidden');
                return;
            }
            payload.StudyGroup = group;
        }

        try {
            const res = await fetch(`/api/admin/users/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!res.ok) {
                const errJson = await res.json();
                errorEl.textContent = errJson.error || 'Ошибка при сохранении.';
                errorEl.classList.remove('hidden');
                return;
            }

            closeEditUserModal();
            showToast('Данные успешно обновлены', 'info');
            logAction('edit', 'Изменен пользователь', fullName);

            if (role === 'student') {
                await loadStudyGroups();
                if (currentGroupName) openGroupEdit(currentGroupName);
            } else {
                await loadTeachers();
                renderTeachersTable();
            }
            loadStats();

        } catch (e) {
            errorEl.textContent = 'Ошибка соединения с сервером.';
            errorEl.classList.remove('hidden');
        }
    };

})();