/**
 * Quiz / QCM Auto-Corrigés Controller for Espace Lycée Ain Jaloula
 */
class QuizManager {
    constructor() {
        this.quizzes = [];
        this.activeQuiz = null;
        this.activeQuestions = [];
        this.builderQuestions = [];
    }

    getAuthHeaders() {
        return window.app ? window.app.getAuthHeaders() : { 'Content-Type': 'application/json' };
    }

    async fetchWithAuth(url, options = {}) {
        return window.app.fetchWithAuth(url, options);
    }

    escapeHtml(str) {
        return window.app ? window.app.escapeHtml(str) : String(str || '');
    }

    openHub() {
        const modal = document.getElementById('quizHubModal');
        if (!modal) return;
        modal.classList.remove('hidden');
        document.body.classList.add('overflow-hidden');

        const isTeacher = window.app?.currentUser?.role === 'teacher';
        const createBtn = document.getElementById('quizOpenCreateBtn');
        if (createBtn) createBtn.classList.toggle('hidden', !isTeacher);

        this.showSection('list');
        this.loadQuizzes();
    }

    closeHub() {
        const modal = document.getElementById('quizHubModal');
        if (modal) modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
    }

    showSection(name) {
        ['quizListSection', 'quizCreateSection', 'quizPlaySection', 'quizResultsSection'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.add('hidden');
        });
        const map = {
            list: 'quizListSection',
            create: 'quizCreateSection',
            play: 'quizPlaySection',
            results: 'quizResultsSection'
        };
        const target = document.getElementById(map[name]);
        if (target) target.classList.remove('hidden');

        const backBtn = document.getElementById('quizBackToListBtn');
        if (backBtn) backBtn.classList.toggle('hidden', name === 'list');
    }

    async loadQuizzes() {
        const container = document.getElementById('quizListContainer');
        if (!container) return;
        container.innerHTML = '<div class="text-center py-10 text-slate-400 text-sm">Chargement des quiz...</div>';

        try {
            const res = await this.fetchWithAuth('/api/quizzes');
            if (!res.ok) throw new Error('Erreur serveur');
            const data = await res.json();
            this.quizzes = data.quizzes || [];
            this.renderQuizList();
        } catch (e) {
            container.innerHTML = '<div class="text-center py-10 text-red-500 text-sm">Impossible de charger les quiz.</div>';
        }
    }

    renderQuizList() {
        const container = document.getElementById('quizListContainer');
        if (!container) return;

        const isTeacher = window.app?.currentUser?.role === 'teacher';
        const isAdmin = Boolean(window.app?.currentUser?.is_admin);
        const uid = window.app?.currentUser?.id;

        if (!this.quizzes.length) {
            container.innerHTML = `
                <div class="text-center py-12 px-4 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <div class="text-4xl mb-2">📝</div>
                    <div class="font-bold text-slate-700 text-sm">Aucun quiz publié pour le moment</div>
                    <p class="text-xs text-slate-500 mt-1">${isTeacher ? 'Cliquez sur « + Nouveau Quiz » pour créer votre premier QCM auto-corrigé.' : 'Vos enseignants publieront bientôt des quiz de révision ici.'}</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.quizzes.map(q => {
            const safeTitle = this.escapeHtml(q.title);
            const safeSubject = this.escapeHtml(q.subject || 'Général');
            const safeClasse = this.escapeHtml(q.classe || 'Toutes les classes');
            const safeDesc = this.escapeHtml(q.description || '');
            const qCount = q.question_count || 0;

            if (isTeacher) {
                const canDelete = isAdmin || (q.author_id === uid);
                const attCount = q.attempts_count || 0;
                const avg = q.avg_percent != null ? `${q.avg_percent}%` : '—';
                return `
                    <div class="p-4 rounded-2xl bg-white border border-slate-200 hover:border-indigo-300 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-1.5 mb-1">
                                <span class="px-2 py-0.5 text-[11px] font-bold rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">${safeSubject}</span>
                                <span class="px-2 py-0.5 text-[11px] font-bold rounded-md bg-slate-100 text-slate-700">🏫 ${safeClasse}</span>
                                <span class="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-50 text-emerald-700">${qCount} question(s)</span>
                            </div>
                            <h4 class="font-extrabold text-slate-900 text-sm sm:text-base truncate">${safeTitle}</h4>
                            ${safeDesc ? `<p class="text-xs text-slate-500 mt-0.5 line-clamp-2">${safeDesc}</p>` : ''}
                            <div class="text-[11px] text-slate-500 mt-1.5 flex items-center gap-3">
                                <span>👥 <b>${attCount}</b> élève(s)</span>
                                <span>🎯 Moyenne : <b>${avg}</b></span>
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button onclick="quizManager.openResults(${q.id})" class="px-3 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-colors">
                                📊 Résultats
                            </button>
                            <button onclick="quizManager.startQuiz(${q.id})" class="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors">
                                👁️ Tester
                            </button>
                            ${canDelete ? `
                                <button onclick="quizManager.deleteQuiz(${q.id})" class="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 transition-colors" title="Supprimer">
                                    🗑️
                                </button>
                            ` : ''}
                        </div>
                    </div>
                `;
            }

            // Vue Élève
            const att = q.my_attempt;
            const scoreBadge = att
                ? `<span class="px-2.5 py-0.5 text-[11px] font-extrabold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">✅ Note : ${att.score}/${att.total}</span>`
                : `<span class="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200">🆕 À faire</span>`;

            return `
                <div class="p-4 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 shadow-xs transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5 mb-1">
                            <span class="px-2 py-0.5 text-[11px] font-bold rounded-md bg-blue-50 text-blue-700 border border-blue-200">${safeSubject}</span>
                            <span class="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-600">${qCount} question(s)</span>
                            ${scoreBadge}
                        </div>
                        <h4 class="font-extrabold text-slate-900 text-sm sm:text-base">${safeTitle}</h4>
                        ${safeDesc ? `<p class="text-xs text-slate-500 mt-0.5">${safeDesc}</p>` : ''}
                    </div>
                    <button onclick="quizManager.startQuiz(${q.id})" class="px-4 py-2 text-xs font-extrabold rounded-xl bg-blue-600 text-white hover:bg-blue-700 shadow-xs transition-all shrink-0">
                        ${att ? '🔄 Refaire le Quiz' : '▶️ Commencer'}
                    </button>
                </div>
            `;
        }).join('');
    }

    openCreateForm() {
        this.builderQuestions = [
            { question_text: '', options: ['', '', '', ''], correct_index: 0 }
        ];
        const titleEl = document.getElementById('quizCreateTitle');
        const descEl = document.getElementById('quizCreateDesc');
        if (titleEl) titleEl.value = '';
        if (descEl) descEl.value = '';
        this.renderBuilderQuestions();
        this.showSection('create');
    }

    addBuilderQuestion() {
        this.builderQuestions.push({ question_text: '', options: ['', '', '', ''], correct_index: 0 });
        this.renderBuilderQuestions();
    }

    removeBuilderQuestion(idx) {
        if (this.builderQuestions.length <= 1) return;
        this.builderQuestions.splice(idx, 1);
        this.renderBuilderQuestions();
    }

    updateBuilderField(qIdx, field, value, optIdx = null) {
        if (!this.builderQuestions[qIdx]) return;
        if (field === 'question_text') {
            this.builderQuestions[qIdx].question_text = value;
        } else if (field === 'correct_index') {
            this.builderQuestions[qIdx].correct_index = parseInt(value, 10) || 0;
        } else if (field === 'option' && optIdx !== null) {
            this.builderQuestions[qIdx].options[optIdx] = value;
        }
    }

    renderBuilderQuestions() {
        const wrap = document.getElementById('quizBuilderQuestions');
        if (!wrap) return;

        wrap.innerHTML = this.builderQuestions.map((q, qIdx) => {
            const letters = ['A', 'B', 'C', 'D'];
            const optsHtml = q.options.map((opt, oIdx) => `
                <div class="flex items-center gap-2">
                    <input type="radio" name="correct_q_${qIdx}" value="${oIdx}" ${q.correct_index === oIdx ? 'checked' : ''}
                           onchange="quizManager.updateBuilderField(${qIdx}, 'correct_index', this.value)"
                           class="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer" title="Bonne réponse">
                    <span class="text-xs font-extrabold text-slate-500 w-4">${letters[oIdx]}</span>
                    <input type="text" value="${this.escapeHtml(opt)}" placeholder="Choix ${letters[oIdx]}${oIdx < 2 ? ' *' : ' (optionnel)'}"
                           oninput="quizManager.updateBuilderField(${qIdx}, 'option', this.value, ${oIdx})"
                           class="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                </div>
            `).join('');

            return `
                <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs font-extrabold text-indigo-700 uppercase">Question ${qIdx + 1}</span>
                        ${this.builderQuestions.length > 1 ? `
                            <button type="button" onclick="quizManager.removeBuilderQuestion(${qIdx})" class="text-xs font-bold text-red-500 hover:text-red-700">✕ Retirer</button>
                        ` : ''}
                    </div>
                    <input type="text" value="${this.escapeHtml(q.question_text)}" placeholder="Énoncé de la question *"
                           oninput="quizManager.updateBuilderField(${qIdx}, 'question_text', this.value)"
                           class="w-full px-3.5 py-2 text-sm font-semibold rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <div class="text-[11px] text-slate-500">Cochez le rond à gauche de la bonne réponse :</div>
                    <div class="space-y-1.5">${optsHtml}</div>
                </div>
            `;
        }).join('');
    }

    async submitCreateQuiz() {
        const title = (document.getElementById('quizCreateTitle')?.value || '').trim();
        const subject = (document.getElementById('quizCreateSubject')?.value || 'Informatique').trim();
        const classe = (document.getElementById('quizCreateClasse')?.value || 'Toutes les classes').trim();
        const description = (document.getElementById('quizCreateDesc')?.value || '').trim();

        if (!title) {
            alert('Veuillez saisir un titre pour le quiz.');
            return;
        }

        const payloadQuestions = this.builderQuestions.map(q => {
            const nonEmpty = [];
            let mappedCorrect = 0;
            q.options.forEach((opt, i) => {
                if (opt && opt.trim()) {
                    if (i === q.correct_index) mappedCorrect = nonEmpty.length;
                    nonEmpty.push(opt.trim());
                }
            });
            return {
                question_text: (q.question_text || '').trim(),
                options: nonEmpty,
                correct_index: mappedCorrect
            };
        });

        try {
            const res = await this.fetchWithAuth('/api/quizzes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, subject, classe, description, questions: payloadQuestions })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erreur lors de la publication du quiz.');
                return;
            }
            this.showSection('list');
            await this.loadQuizzes();
        } catch (e) {
            alert('Erreur réseau lors de la création du quiz.');
        }
    }

    async startQuiz(quizId) {
        const container = document.getElementById('quizPlayContainer');
        if (!container) return;
        container.innerHTML = '<div class="text-center py-10 text-slate-400 text-sm">Chargement des questions...</div>';
        this.showSection('play');

        try {
            const res = await this.fetchWithAuth(`/api/quizzes/${quizId}`);
            const data = await res.json();
            if (!res.ok) {
                container.innerHTML = `<div class="text-center py-10 text-red-500 text-sm">${this.escapeHtml(data.error || 'Erreur')}</div>`;
                return;
            }
            this.activeQuiz = data.quiz;
            this.activeQuestions = data.questions || [];
            this.renderPlayForm();
        } catch (e) {
            container.innerHTML = '<div class="text-center py-10 text-red-500 text-sm">Erreur de chargement.</div>';
        }
    }

    renderPlayForm() {
        const container = document.getElementById('quizPlayContainer');
        if (!container || !this.activeQuiz) return;

        const letters = ['A', 'B', 'C', 'D'];
        const qHtml = this.activeQuestions.map((q, idx) => `
            <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div class="font-bold text-slate-900 text-sm">
                    <span class="text-blue-600 mr-1">${idx + 1}.</span> ${this.escapeHtml(q.question_text)}
                </div>
                <div class="space-y-1.5">
                    ${(q.options || []).map((opt, oIdx) => `
                        <label class="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-400 cursor-pointer transition-all">
                            <input type="radio" name="quiz_ans_${q.id}" value="${oIdx}" class="w-4 h-4 text-blue-600 focus:ring-blue-500">
                            <span class="text-xs font-extrabold text-slate-400">${letters[oIdx] || oIdx + 1}</span>
                            <span class="text-xs sm:text-sm text-slate-800">${this.escapeHtml(opt)}</span>
                        </label>
                    `).join('')}
                </div>
            </div>
        `).join('');

        container.innerHTML = `
            <div class="space-y-4">
                <div class="p-4 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white">
                    <div class="text-[11px] font-bold uppercase tracking-wider text-blue-100">${this.escapeHtml(this.activeQuiz.subject)} • ${this.escapeHtml(this.activeQuiz.classe)}</div>
                    <h4 class="text-lg font-extrabold mt-0.5">${this.escapeHtml(this.activeQuiz.title)}</h4>
                    ${this.activeQuiz.description ? `<p class="text-xs text-blue-100 mt-1">${this.escapeHtml(this.activeQuiz.description)}</p>` : ''}
                </div>
                <div class="space-y-3">${qHtml}</div>
                <div class="flex justify-end pt-2">
                    <button type="button" onclick="quizManager.submitAnswers()" class="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-md transition-all">
                        ✅ Valider mes réponses
                    </button>
                </div>
            </div>
        `;
    }

    async submitAnswers() {
        if (!this.activeQuiz) return;
        const answers = {};
        for (const q of this.activeQuestions) {
            const checked = document.querySelector(`input[name="quiz_ans_${q.id}"]:checked`);
            answers[String(q.id)] = checked ? parseInt(checked.value, 10) : -1;
        }

        try {
            const res = await this.fetchWithAuth(`/api/quizzes/${this.activeQuiz.id}/submit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ answers })
            });
            const data = await res.json();
            if (!res.ok) {
                alert(data.error || 'Erreur lors de la validation.');
                return;
            }
            this.renderCorrection(data);
        } catch (e) {
            alert('Erreur réseau.');
        }
    }

    renderCorrection(data) {
        const container = document.getElementById('quizPlayContainer');
        if (!container) return;

        const pct = data.percent || 0;
        const bannerColor = pct >= 70 ? 'from-emerald-600 to-teal-600' : (pct >= 50 ? 'from-amber-500 to-orange-500' : 'from-rose-600 to-red-600');

        const detailsHtml = (data.correction || []).map((c, idx) => {
            const optsHtml = (c.options || []).map((opt, oIdx) => {
                let cls = 'bg-white border-slate-200 text-slate-600';
                let tag = '';
                if (oIdx === c.correct_index) {
                    cls = 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold';
                    tag = '<span class="ml-auto text-[11px] font-extrabold text-emerald-700">✓ Bonne réponse</span>';
                } else if (oIdx === c.chosen_index && !c.is_correct) {
                    cls = 'bg-red-50 border-red-400 text-red-900 font-bold';
                    tag = '<span class="ml-auto text-[11px] font-extrabold text-red-600">✗ Votre choix</span>';
                }
                return `<div class="px-3 py-2 rounded-xl border text-xs flex items-center gap-2 ${cls}"><span>${this.escapeHtml(opt)}</span>${tag}</div>`;
            }).join('');

            return `
                <div class="p-4 rounded-2xl border ${c.is_correct ? 'border-emerald-200 bg-emerald-50/30' : 'border-red-200 bg-red-50/30'} space-y-2">
                    <div class="font-bold text-sm text-slate-900 flex items-center justify-between gap-2">
                        <span>${idx + 1}. ${this.escapeHtml(c.question_text)}</span>
                        <span class="text-xs font-extrabold ${c.is_correct ? 'text-emerald-600' : 'text-red-600'} shrink-0">${c.is_correct ? '✅ Juste' : '❌ Faux'}</span>
                    </div>
                    <div class="space-y-1.5">${optsHtml}</div>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="space-y-4">
                <div class="p-5 rounded-2xl bg-gradient-to-r ${bannerColor} text-white text-center shadow-md">
                    <div class="text-xs font-bold uppercase tracking-wider opacity-90">Résultat immédiat</div>
                    <div class="text-3xl font-black mt-1">${data.score} / ${data.total} <span class="text-lg font-bold opacity-90">(${pct}%)</span></div>
                    <div class="text-xs mt-1 opacity-90">${pct >= 70 ? 'Excellent travail ! 🎉' : (pct >= 50 ? 'Bien ! Continuez à réviser 👍' : 'Revoyez la correction ci-dessous et réessayez 💪')}</div>
                </div>
                <div class="space-y-3">${detailsHtml}</div>
                <div class="flex justify-end gap-2 pt-2">
                    <button onclick="quizManager.showSection('list'); quizManager.loadQuizzes();" class="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold">
                        ← Retour aux Quiz
                    </button>
                </div>
            </div>
        `;
    }

    async openResults(quizId) {
        const container = document.getElementById('quizResultsContainer');
        if (!container) return;
        container.innerHTML = '<div class="text-center py-10 text-slate-400 text-sm">Chargement des résultats...</div>';
        this.showSection('results');

        try {
            const res = await this.fetchWithAuth(`/api/quizzes/${quizId}/results`);
            const data = await res.json();
            if (!res.ok) {
                container.innerHTML = `<div class="text-center py-10 text-red-500 text-sm">${this.escapeHtml(data.error || 'Erreur')}</div>`;
                return;
            }
            const results = data.results || [];
            const header = `
                <div class="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 mb-3">
                    <div class="text-xs font-bold text-indigo-700">${this.escapeHtml(data.quiz.subject)} • ${this.escapeHtml(data.quiz.classe)}</div>
                    <h4 class="font-extrabold text-slate-900 text-base">${this.escapeHtml(data.quiz.title)}</h4>
                    <div class="text-xs text-slate-600 mt-1">${results.length} tentative(s) enregistrée(s)</div>
                </div>
            `;
            if (!results.length) {
                container.innerHTML = header + '<div class="text-center py-8 text-slate-500 text-sm">Aucun élève n\'a encore répondu à ce quiz.</div>';
                return;
            }
            const rowsHtml = results.map(r => {
                const pct = r.total > 0 ? Math.round((r.score / r.total) * 100) : 0;
                const badgeCls = pct >= 70 ? 'bg-emerald-100 text-emerald-800' : (pct >= 50 ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700');
                return `
                    <tr class="border-b border-slate-100">
                        <td class="px-4 py-2.5 text-xs font-bold text-slate-800">${this.escapeHtml(r.student_name)}</td>
                        <td class="px-4 py-2.5 text-xs text-slate-600">${this.escapeHtml(r.student_classe)}</td>
                        <td class="px-4 py-2.5 text-xs"><span class="px-2 py-0.5 rounded-full font-extrabold ${badgeCls}">${r.score}/${r.total} (${pct}%)</span></td>
                        <td class="px-4 py-2.5 text-[11px] text-slate-500 font-mono">${this.escapeHtml((r.submitted_at || '').slice(0, 16))}</td>
                    </tr>
                `;
            }).join('');

            container.innerHTML = header + `
                <div class="overflow-x-auto rounded-2xl border border-slate-200">
                    <table class="w-full text-left">
                        <thead class="bg-slate-50 text-[11px] uppercase text-slate-500 font-bold border-b border-slate-200">
                            <tr>
                                <th class="px-4 py-2.5">Élève</th>
                                <th class="px-4 py-2.5">Classe</th>
                                <th class="px-4 py-2.5">Note</th>
                                <th class="px-4 py-2.5">Date</th>
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
            `;
        } catch (e) {
            container.innerHTML = '<div class="text-center py-10 text-red-500 text-sm">Erreur de chargement.</div>';
        }
    }

    async deleteQuiz(quizId) {
        if (!confirm('Supprimer ce quiz et tous ses résultats ?')) return;
        try {
            const res = await this.fetchWithAuth(`/api/quizzes/${quizId}`, { method: 'DELETE' });
            if (res.ok) {
                await this.loadQuizzes();
            } else {
                const data = await res.json();
                alert(data.error || 'Erreur lors de la suppression.');
            }
        } catch (e) {
            alert('Erreur réseau.');
        }
    }
}

window.quizManager = new QuizManager();
