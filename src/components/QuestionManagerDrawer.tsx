import { useEffect, useState, type FormEvent } from 'react';
import {
  X,
  Trash2,
  Plus,
  Pencil,
  AlertCircle,
  Check,
  Loader2,
  Save,
  Shuffle,
  Search,
  BookOpen,
} from 'lucide-react';
import {
  MAX_DURATION_SEC,
  MAX_QUESTIONS_PER_MATCH,
  MIN_DURATION_SEC,
  OPTION_MAX_LENGTH,
  QUESTION_MAX_LENGTH,
  type NewQuestionInput,
} from '../services/matchService';
import {
  CATEGORY_LABELS,
  DIFFICULTY_LABELS,
  USER_QUESTION_BANK,
  type BankQuestion,
  type QuestionCategory,
  type QuestionDifficulty,
} from '../data/questionBank';
import type { MatchId, MatchQuestionDocument } from '../types/tournament';

interface QuestionManagerDrawerProps {
  open: boolean;
  initialMatchId: MatchId;
  extraMode?: boolean;
  semi1Label: string;
  semi2Label: string;
  finalLabel: string;
  semi1Questions: MatchQuestionDocument[];
  semi2Questions: MatchQuestionDocument[];
  finalQuestions: MatchQuestionDocument[];
  busy: boolean;
  onClose: () => void;
  onAddQuestion: (matchId: MatchId, input: NewQuestionInput) => Promise<void>;
  onBatchAddQuestions: (
    matchId: MatchId,
    inputs: NewQuestionInput[]
  ) => Promise<number>;
  onUpdateQuestion: (
    matchId: MatchId,
    questionId: string,
    input: NewQuestionInput
  ) => Promise<void>;
  onDeleteQuestion: (matchId: MatchId, questionId: string) => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

const MATCH_NAMES: Record<MatchId, string> = {
  semi1: 'Semifinal 1',
  semi2: 'Semifinal 2',
  final: 'Grande Final',
};

type DifficultyFilter = QuestionDifficulty | 'all' | 'semifinal';

function defaultDifficultyForMatch(matchId: MatchId): DifficultyFilter {
  return matchId === 'final' ? 'dificil' : 'semifinal';
}

function matchesDifficulty(
  item: BankQuestion,
  filter: DifficultyFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'semifinal') {
    return item.difficulty === 'facil' || item.difficulty === 'media';
  }
  return item.difficulty === filter;
}

const DIFFICULTY_BADGE_STYLES: Record<QuestionDifficulty, string> = {
  facil: 'bg-[#38BDF8]/15 text-[#7DD3FC]',
  media: 'bg-[#F59E0B]/15 text-[#FDE68A]',
  dificil: 'bg-[#EF4444]/15 text-[#FCA5A5]',
};

export function QuestionManagerDrawer({
  open,
  initialMatchId,
  extraMode = false,
  semi1Label,
  semi2Label,
  finalLabel,
  semi1Questions,
  semi2Questions,
  finalQuestions,
  busy,
  onClose,
  onAddQuestion,
  onBatchAddQuestions,
  onUpdateQuestion,
  onDeleteQuestion,
}: QuestionManagerDrawerProps) {
  const [selectedMatch, setSelectedMatch] = useState<MatchId>(initialMatchId);
  const [drawerTab, setDrawerTab] = useState<'manual' | 'bank'>('manual');
  const [bankCategory, setBankCategory] = useState<QuestionCategory | 'all'>(
    'all'
  );
  const [bankDifficulty, setBankDifficulty] = useState<DifficultyFilter>(() =>
    defaultDifficultyForMatch(initialMatchId)
  );
  const [bankSearch, setBankSearch] = useState('');
  const [bankFeedback, setBankFeedback] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [optE, setOptE] = useState('');
  const [correctIndex, setCorrectIndex] = useState(0);
  const [durationSec, setDurationSec] = useState(20);
  const [isExtra, setIsExtra] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const resetForm = (nextExtra = false) => {
    setEditingId(null);
    setText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setOptE('');
    setCorrectIndex(0);
    setDurationSec(20);
    setIsExtra(nextExtra);
    setFormError(null);
  };

  useEffect(() => {
    if (open) {
      setSelectedMatch(initialMatchId);
      setBankDifficulty(defaultDifficultyForMatch(initialMatchId));
      setDrawerTab(extraMode ? 'bank' : 'manual');
      setBankFeedback(null);
      resetForm(Boolean(extraMode && initialMatchId === 'final'));
    }
  }, [open, initialMatchId, extraMode]);

  if (!open) return null;

  const activeQuestions =
    selectedMatch === 'semi1'
      ? semi1Questions
      : selectedMatch === 'semi2'
        ? semi2Questions
        : finalQuestions;

  const activeLabel =
    selectedMatch === 'semi1'
      ? semi1Label
      : selectedMatch === 'semi2'
        ? semi2Label
        : finalLabel;

  const usedTexts = new Set(
    [...semi1Questions, ...semi2Questions, ...finalQuestions].map((q) =>
      q.text.trim().toLowerCase()
    )
  );
  const remainingSlots = Math.max(
    0,
    MAX_QUESTIONS_PER_MATCH - activeQuestions.length
  );

  const filteredBank = USER_QUESTION_BANK.filter((item) => {
    if (!matchesDifficulty(item, bankDifficulty)) return false;
    if (bankCategory !== 'all' && item.category !== bankCategory) return false;
    const term = bankSearch.trim().toLowerCase();
    if (!term) return true;
    return (
      item.text.toLowerCase().includes(term) ||
      item.options.some((opt) => opt.toLowerCase().includes(term))
    );
  });

  const availableForCurrentFilter = USER_QUESTION_BANK.filter(
    (item) =>
      matchesDifficulty(item, bankDifficulty) &&
      (bankCategory === 'all' || item.category === bankCategory) &&
      !usedTexts.has(item.text.trim().toLowerCase())
  );

  const handleAddFromBank = async (item: BankQuestion) => {
    setBankFeedback(null);
    setFormError(null);
    try {
      await onAddQuestion(selectedMatch, {
        text: item.text,
        options: item.options,
        correctIndex: item.correctIndex,
        durationSec: item.durationSec,
        isExtra: selectedMatch === 'final' && extraMode,
      });
      setBankFeedback(`Pergunta adicionada na ${MATCH_NAMES[selectedMatch]}.`);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Não foi possível adicionar esta pergunta.'
      );
    }
  };

  const handleRandomFill = async (count: number) => {
    setBankFeedback(null);
    setFormError(null);
    if (remainingSlots <= 0) {
      setFormError(
        `A ${MATCH_NAMES[selectedMatch]} já atingiu o limite de ${MAX_QUESTIONS_PER_MATCH} perguntas.`
      );
      return;
    }

    const available = availableForCurrentFilter;

    if (available.length === 0) {
      setFormError(
        'Todas as perguntas deste filtro já foram usadas em alguma fase.'
      );
      return;
    }

    // Fisher-Yates shuffle
    const shuffled = [...available];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const pick = shuffled.slice(0, Math.min(count, remainingSlots));
    try {
      const added = await onBatchAddQuestions(
        selectedMatch,
        pick.map((item) => ({
          text: item.text,
          options: item.options,
          correctIndex: item.correctIndex,
          durationSec: item.durationSec,
          isExtra: selectedMatch === 'final' && extraMode,
        }))
      );
      setBankFeedback(
        `${added} ${added === 1 ? 'pergunta sorteada' : 'perguntas sorteadas'} para a ${MATCH_NAMES[selectedMatch]} (sem repetir entre fases).`
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Não foi possível importar as perguntas.'
      );
    }
  };

  const handleStartEdit = (q: MatchQuestionDocument) => {
    setDrawerTab('manual');
    setEditingId(q.id);
    setText(q.text);
    setOptA(q.options[0] ?? '');
    setOptB(q.options[1] ?? '');
    setOptC(q.options[2] ?? '');
    setOptD(q.options[3] ?? '');
    setOptE(q.options[4] ?? '');
    setCorrectIndex(q.correctIndex);
    setDurationSec(q.durationSec);
    setIsExtra(Boolean(q.isExtra));
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedText = text.trim();
    const options: [string, string, string, string, string] = [
      optA.trim(),
      optB.trim(),
      optC.trim(),
      optD.trim(),
      optE.trim(),
    ];

    if (trimmedText.length < 3) {
      setFormError('Escreva o enunciado da pergunta (mínimo 3 caracteres).');
      return;
    }
    if (options.some((o) => o.length === 0)) {
      setFormError('Preencha todas as 5 alternativas (A, B, C, D e E).');
      return;
    }

    setFormError(null);
    const payload: NewQuestionInput = {
      text: trimmedText,
      options,
      correctIndex,
      durationSec,
      isExtra: selectedMatch === 'final' ? isExtra : false,
    };

    try {
      if (editingId) {
        await onUpdateQuestion(selectedMatch, editingId, payload);
      } else {
        await onAddQuestion(selectedMatch, payload);
      }
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar esta pergunta.'
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Banco de perguntas do campeonato"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
    >
      <div className="flex max-h-[92svh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0B1222] shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
          <div>
            <p className="text-xs font-medium text-[#F59E0B]">
              Perguntas próprias · 5 alternativas (A a E)
            </p>
            <h2 className="font-display text-2xl font-bold text-[#F8FAFC] sm:text-3xl">
              Gerenciar Perguntas
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar editor de perguntas"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 text-[#94A3B8] transition-colors hover:border-white/40 hover:text-[#F8FAFC] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Seletor entre Semifinal 1, Semifinal 2 e Grande Final */}
        <div className="border-b border-white/10 px-5 py-3 sm:px-6">
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#070B14] p-1">
            {(
              [
                { id: 'semi1' as MatchId, count: semi1Questions.length },
                { id: 'semi2' as MatchId, count: semi2Questions.length },
                { id: 'final' as MatchId, count: finalQuestions.length },
              ] as const
            ).map((tab) => {
              const active = selectedMatch === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedMatch(tab.id);
                    setBankDifficulty(defaultDifficultyForMatch(tab.id));
                    setBankFeedback(null);
                    resetForm();
                  }}
                  className={`min-h-[40px] rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer sm:px-3 sm:text-sm ${
                    active
                      ? tab.id === 'final'
                        ? 'bg-[#F59E0B] text-[#070B14]'
                        : 'bg-[#38BDF8] text-[#070B14]'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {MATCH_NAMES[tab.id]} ({tab.count})
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[#94A3B8]">
            Fase selecionada:{' '}
            <strong className="text-[#F8FAFC]">
              {MATCH_NAMES[selectedMatch]} · {activeLabel}
            </strong>
          </p>
        </div>

        {/* Formulário Manual / Banco Pronto + Lista */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Alternador entre criar manualmente e importar do banco */}
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#070B14] p-1">
            <button
              type="button"
              onClick={() => {
                setDrawerTab('manual');
                setBankFeedback(null);
                setFormError(null);
              }}
              className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                drawerTab === 'manual'
                  ? 'bg-[#16223D] text-[#F8FAFC] border border-white/15'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Criar / Editar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerTab('bank');
                setBankFeedback(null);
                setFormError(null);
              }}
              className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer sm:text-sm ${
                drawerTab === 'bank'
                  ? 'bg-[#38BDF8] text-[#070B14]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Banco pronto ({USER_QUESTION_BANK.length})</span>
            </button>
          </div>

          {drawerTab === 'bank' ? (
            <div className="space-y-4">
              {selectedMatch === 'final' && extraMode && (
                <div className="rounded-lg border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#FDE68A]">
                  <strong>Empate na Grande Final:</strong> escolha ou sorteie 1
                  pergunta extra abaixo. Ela será marcada como{' '}
                  <strong>DESEMPATE</strong>.
                </div>
              )}

              {/* Ações rápidas de sorteio */}
              <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0F172A] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-[#CBD5E1]">
                  <p className="font-semibold text-[#F8FAFC]">
                    Sortear direto para {MATCH_NAMES[selectedMatch]}
                  </p>
                  <p className="mt-0.5 text-[#94A3B8] tabular-nums">
                    Nível:{' '}
                    <strong
                      className={
                        bankDifficulty === 'dificil'
                          ? 'text-[#FCA5A5]'
                          : 'text-[#38BDF8]'
                      }
                    >
                      {DIFFICULTY_LABELS[bankDifficulty]}
                    </strong>{' '}
                    · {availableForCurrentFilter.length} disponíveis · Vagas:{' '}
                    {remainingSlots}/{MAX_QUESTIONS_PER_MATCH}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[1, 5, 10].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      disabled={busy || remainingSlots <= 0}
                      onClick={() => void handleRandomFill(qty)}
                      className={`flex min-h-[38px] items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold text-[#070B14] transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap ${
                        selectedMatch === 'final'
                          ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                          : 'bg-[#38BDF8] hover:bg-[#0EA5E9]'
                      }`}
                    >
                      <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+{qty} {qty === 1 ? 'extra' : 'sorteadas'}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Filtro por nível, categoria e busca */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Buscar por time, jogador ou competição..."
                    className="min-h-[40px] w-full rounded-lg border border-white/15 bg-[#070B14] pl-9 pr-3 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none sm:text-sm"
                  />
                </div>
                <select
                  value={bankDifficulty}
                  onChange={(e) =>
                    setBankDifficulty(e.target.value as DifficultyFilter)
                  }
                  aria-label="Filtrar nível de dificuldade"
                  className="min-h-[40px] rounded-lg border border-white/15 bg-[#070B14] px-3 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none sm:text-sm"
                >
                  {(
                    [
                      'semifinal',
                      'facil',
                      'media',
                      'dificil',
                      'all',
                    ] as DifficultyFilter[]
                  ).map((diff) => (
                    <option key={diff} value={diff}>
                      {DIFFICULTY_LABELS[diff]}
                    </option>
                  ))}
                </select>
                <select
                  value={bankCategory}
                  onChange={(e) =>
                    setBankCategory(e.target.value as QuestionCategory | 'all')
                  }
                  aria-label="Filtrar categoria"
                  className="min-h-[40px] rounded-lg border border-white/15 bg-[#070B14] px-3 text-xs text-[#F8FAFC] focus:border-[#38BDF8] focus:outline-none sm:text-sm"
                >
                  {(
                    Object.keys(CATEGORY_LABELS) as Array<
                      QuestionCategory | 'all'
                    >
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              {bankFeedback && (
                <div className="rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-3.5 py-2.5 text-xs font-medium text-[#E0F2FE]">
                  {bankFeedback}
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3.5 py-2.5 text-sm text-[#FDE68A]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              {/* Lista do banco */}
              <ul className="max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
                {filteredBank.map((item) => {
                  const alreadyUsed = usedTexts.has(
                    item.text.trim().toLowerCase()
                  );
                  return (
                    <li
                      key={item.id}
                      className={`rounded-lg border p-3.5 ${
                        alreadyUsed
                          ? 'border-white/5 bg-[#0B1222] opacity-60'
                          : 'border-white/10 bg-[#0F172A]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold ${DIFFICULTY_BADGE_STYLES[item.difficulty]}`}
                            >
                              {item.difficulty === 'facil'
                                ? 'Fácil'
                                : item.difficulty === 'media'
                                  ? 'Média'
                                  : 'Difícil'}
                            </span>
                            <span className="font-semibold text-[#F59E0B]">
                              {CATEGORY_LABELS[item.category]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {item.durationSec}s
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#38BDF8]">
                              Correta: {OPTION_LETTERS[item.correctIndex]}
                            </span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-[#F8FAFC]">
                            {item.text}
                          </p>
                          <div className="mt-1.5 grid grid-cols-1 gap-1 text-xs text-[#94A3B8] sm:grid-cols-2">
                            {OPTION_LETTERS.map((letter, oIdx) => (
                              <span
                                key={letter}
                                className={
                                  item.correctIndex === oIdx
                                    ? 'truncate font-semibold text-[#38BDF8]'
                                    : 'truncate'
                                }
                              >
                                {letter}) {item.options[oIdx]}
                              </span>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || alreadyUsed || remainingSlots <= 0}
                          onClick={() => void handleAddFromBank(item)}
                          className="flex min-h-[36px] shrink-0 items-center gap-1 rounded-md border border-[#38BDF8]/50 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] transition-colors hover:bg-[#38BDF8] hover:text-[#070B14] disabled:border-white/15 disabled:text-[#94A3B8] disabled:hover:bg-transparent disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                        >
                          {alreadyUsed ? (
                            <>
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Já usada</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Adicionar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </li>
                  );
                })}
                {filteredBank.length === 0 && (
                  <p className="py-6 text-center text-xs text-[#94A3B8]">
                    Nenhuma pergunta encontrada para essa busca.
                  </p>
                )}
              </ul>
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#F8FAFC]">
                {editingId
                  ? 'Editando pergunta'
                  : selectedMatch === 'final' && isExtra
                    ? 'Nova pergunta extra de desempate'
                    : 'Nova pergunta'}
              </p>
              {editingId && (
                <button
                  type="button"
                  onClick={() => resetForm(false)}
                  className="text-xs font-medium text-[#94A3B8] underline underline-offset-2 hover:text-[#F8FAFC] cursor-pointer"
                >
                  Cancelar edição
                </button>
              )}
            </div>

            {selectedMatch === 'final' && extraMode && !editingId && (
              <div className="rounded-lg border border-[#F59E0B]/45 bg-[#F59E0B]/10 px-3.5 py-2.5 text-xs text-[#FDE68A]">
                <strong>Empate na Grande Final:</strong> cadastre uma pergunta
                extra abaixo para decidir o campeão. Assim que salvar, o botão
                para lançá-la aparecerá na Arena da Grande Final.
              </div>
            )}

            <div>
              <label
                htmlFor="q-text"
                className="mb-1.5 block text-sm font-medium text-[#F8FAFC]"
              >
                Enunciado da pergunta
              </label>
              <textarea
                id="q-text"
                rows={2}
                maxLength={QUESTION_MAX_LENGTH}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Cole ou digite sua pergunta de futebol..."
                className="w-full rounded-lg border border-white/15 bg-[#070B14] px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:border-[#38BDF8] focus:outline-none"
              />
            </div>

            {/* Cinco Alternativas: A, B, C, D e E */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[
                { idx: 0, letter: 'A', val: optA, set: setOptA },
                { idx: 1, letter: 'B', val: optB, set: setOptB },
                { idx: 2, letter: 'C', val: optC, set: setOptC },
                { idx: 3, letter: 'D', val: optD, set: setOptD },
                { idx: 4, letter: 'E', val: optE, set: setOptE },
              ].map((opt) => {
                const isCorrect = correctIndex === opt.idx;
                return (
                  <div
                    key={opt.letter}
                    className={opt.letter === 'E' ? 'sm:col-span-2' : ''}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor={`opt-${opt.letter}`}
                        className="text-xs font-medium text-[#CBD5E1]"
                      >
                        Alternativa {opt.letter}
                      </label>
                      <button
                        type="button"
                        onClick={() => setCorrectIndex(opt.idx)}
                        className={`flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer ${
                          isCorrect
                            ? 'text-[#38BDF8]'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {isCorrect && (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{isCorrect ? 'Correta' : 'Marcar correta'}</span>
                      </button>
                    </div>
                    <input
                      id={`opt-${opt.letter}`}
                      type="text"
                      maxLength={OPTION_MAX_LENGTH}
                      value={opt.val}
                      onChange={(e) => {
                        opt.set(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder={`Texto da alternativa ${opt.letter}`}
                      className={`min-h-[42px] w-full rounded-lg border bg-[#070B14] px-3 py-2 text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none ${
                        isCorrect
                          ? 'border-[#38BDF8]/70'
                          : 'border-white/15 focus:border-[#38BDF8]'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-wrap items-end gap-4">
                <div className="w-36 sm:w-44">
                  <label
                    htmlFor="q-duration"
                    className="mb-1 block text-xs font-medium text-[#CBD5E1]"
                  >
                    Cronômetro (segundos)
                  </label>
                  <input
                    id="q-duration"
                    type="number"
                    min={MIN_DURATION_SEC}
                    max={MAX_DURATION_SEC}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="min-h-[42px] w-full rounded-lg border border-white/15 bg-[#070B14] px-3 py-2 font-mono text-sm tabular-nums text-[#F59E0B] focus:border-[#F59E0B] focus:outline-none"
                  />
                </div>

                {selectedMatch === 'final' && (
                  <label className="flex min-h-[42px] items-center gap-2 text-xs font-medium text-[#F59E0B] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isExtra}
                      onChange={(e) => setIsExtra(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#F59E0B]"
                    />
                    <span>Pergunta extra (desempate)</span>
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-md px-5 py-2.5 text-sm font-bold text-[#070B14] transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer ${
                  selectedMatch === 'final' && isExtra
                    ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                    : 'bg-[#38BDF8] hover:bg-[#0EA5E9]'
                }`}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : editingId ? (
                  <Save className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {editingId
                    ? 'Salvar alterações'
                    : selectedMatch === 'final' && isExtra
                      ? 'Adicionar pergunta extra'
                      : `Adicionar na ${MATCH_NAMES[selectedMatch]}`}
                </span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-3.5 py-2.5 text-sm text-[#FDE68A]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}
          </form>
          )}

          {/* Lista de Perguntas Cadastradas */}
          <div className="mt-7 border-t border-white/10 pt-5">
            <h3 className="font-display text-xl font-bold text-[#F8FAFC]">
              Perguntas da {MATCH_NAMES[selectedMatch]} ({activeQuestions.length})
            </h3>

            {activeQuestions.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-white/15 bg-[#070B14]/60 px-4 py-6 text-center text-sm text-[#94A3B8]">
                Nenhuma pergunta cadastrada para esta fase. Insira suas próprias
                perguntas acima.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {activeQuestions.map((q, idx) => (
                  <li
                    key={q.id}
                    className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 ${
                      editingId === q.id
                        ? 'border-[#F59E0B]/60 bg-[#1B1914]'
                        : 'border-white/10 bg-[#0F172A]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8] tabular-nums">
                        <span className="font-mono font-bold text-[#F59E0B]">
                          {idx + 1}.
                        </span>
                        {q.isExtra && (
                          <span className="rounded bg-[#F59E0B]/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F59E0B]">
                            DESEMPATE
                          </span>
                        )}
                        <span>{q.durationSec}s</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#38BDF8]">
                          Correta: {OPTION_LETTERS[q.correctIndex] ?? '—'}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#F8FAFC]">
                        {q.text}
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-1 text-xs text-[#94A3B8] sm:grid-cols-2">
                        {OPTION_LETTERS.map((letter, oIdx) => (
                          <span
                            key={letter}
                            className={
                              q.correctIndex === oIdx
                                ? 'truncate font-semibold text-[#38BDF8]'
                                : 'truncate'
                            }
                          >
                            {letter}) {q.options[oIdx]}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStartEdit(q)}
                        aria-label={`Editar pergunta ${idx + 1}`}
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/10 hover:text-[#38BDF8] disabled:opacity-40 cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          if (editingId === q.id) resetForm();
                          void onDeleteQuestion(selectedMatch, q.id);
                        }}
                        aria-label={`Remover pergunta ${idx + 1}`}
                        className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] transition-colors hover:bg-white/10 hover:text-[#F59E0B] disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
