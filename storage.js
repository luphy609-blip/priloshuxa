const defaults = { tasks: [], goals: [], operations: [], notes: [] };
let storedData = null;
try {
  storedData = JSON.parse(localStorage.getItem('prilozhuhaData') || 'null');
} catch {
  storedData = null;
}
let data = { ...defaults, ...(storedData || {}) };
if (!Array.isArray(data.tasks)) data.tasks = [];
if (!Array.isArray(data.goals)) data.goals = [];
if (!Array.isArray(data.operations)) data.operations = [];
if (!Array.isArray(data.notes)) data.notes = [];
data.goals.forEach((goal) => {
  if (!Number.isFinite(Number(goal.balanceFunded))) goal.balanceFunded = Number(goal.saved) || 0;
});
let savedState = JSON.stringify(data);
function save() {
  try {
    const next = JSON.stringify(data);
    localStorage.setItem('prilozhuhaData', next);
    savedState = next;
  } catch {
    data = JSON.parse(savedState);
    render();
    toast('Не удалось сохранить данные. Проверь свободное место.');
    return false;
  }
  render();
  return true;
}
function exportData() {
  const backup = { version: 1, exportedAt: new Date().toISOString(), data, profile: profileSettings };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = 'prilozhuha-backup-' + localDateKey(new Date()) + '.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('Резервная копия скачана');
}
const rollbackKey = 'prilozhuhaBeforeImport';

function validateBackup(backup) {
  const { tasks, goals, operations, notes = [] } = backup?.data || {};
  const validText = (row) => typeof row === 'string' || typeof row?.text === 'string';
  const validTask = (task) =>
    validText(task) &&
    (task.dueDate == null || typeof task.dueDate === 'string') &&
    (!task.subtasks || (Array.isArray(task.subtasks) && task.subtasks.every(validText)));
  const positive = (n) => Number.isFinite(Number(n)) && Number(n) > 0;
  if (
    backup?.version !== 1 ||
    ![tasks, goals, operations, notes].every(Array.isArray) ||
    !tasks.every(validTask) ||
    !notes.every((n) => typeof n?.title === 'string' && typeof n.body === 'string') ||
    !operations.every(
      (op) => typeof op?.name === 'string' && ['plus', 'minus'].includes(op.type) && positive(op.amount),
    ) ||
    !goals.every(
      (g) =>
        typeof g?.name === 'string' &&
        (!g.date || (typeof g.date === 'string' && Number.isFinite(Date.parse(g.date + 'T00:00:00')))) &&
        positive(g.price) &&
        Number.isFinite(Number(g.saved ?? 0)) &&
        Number(g.saved ?? 0) >= 0 &&
        Number.isFinite(Number(g.balanceFunded ?? 0)),
    )
  ) {
    throw Error('Проверь формат и содержимое копии');
  }
  const profile = backup.profile || profileSettings;
  if (
    typeof profile.nickname !== 'string' ||
    !profile.nickname.trim() ||
    !['light', 'dark', 'glass'].includes(profile.theme)
  )
    throw Error('Ошибка в профиле');
  return {
    data: {
      tasks,
      operations,
      notes,
      goals: goals.map((g) => ({
        ...g,
        balanceFunded: Number(g.balanceFunded ?? g.saved ?? 0),
      })),
    },
    profile: { nickname: Array.from(profile.nickname.trim()).slice(0, 32).join(''), theme: profile.theme },
  };
}

function restoreBackup(backup) {
  const next = validateBackup(backup);
  const { tasks, goals, operations, notes } = next.data;
  const date = new Date(backup.exportedAt);
  const label = Number.isFinite(date.getTime()) ? date.toLocaleString('ru-RU') : 'без даты';
  if (
    !confirm(
      [
        'Заменить данные и профиль копией (' + label + ')?',
        'Задач — ' + tasks.length + ', целей — ' + goals.length,
        'Операций — ' + operations.length + ', заметок — ' + notes.length,
        'Предыдущую версию можно вернуть из профиля.',
      ].join('\\n'),
    )
  )
    return;
  const previous = JSON.stringify({
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
    profile: profileSettings,
  });
  const oldProfile = localStorage.getItem('prilozhuhaProfile');
  const oldRollback = localStorage.getItem(rollbackKey);
  localStorage.setItem(rollbackKey, previous);
  try {
    localStorage.setItem('prilozhuhaProfile', JSON.stringify(next.profile));
    localStorage.setItem('prilozhuhaData', JSON.stringify(next.data));
  } catch {
    for (const [key, value] of [
      [rollbackKey, oldRollback],
      ['prilozhuhaProfile', oldProfile],
    ]) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    }
    throw Error('Недостаточно места для восстановления');
  }
  data = next.data;
  savedState = JSON.stringify(data);
  profileSettings = next.profile;
  taskFilter.value = ledgerSearch.value = noteSearch.value = '';
  applyProfile();
  closeModal();
  render();
  toast('Данные восстановлены');
}

async function importData(input) {
  const file = input.files?.[0];
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw Error('Файл больше 5 МБ');
    restoreBackup(JSON.parse(await file.text()));
  } catch (error) {
    toast(error instanceof SyntaxError ? 'Файл не является JSON' : error.message);
  } finally {
    input.value = '';
  }
}

function undoImport() {
  try {
    const previous = localStorage.getItem(rollbackKey);
    if (!previous) return toast('Пока нет предыдущей копии');
    restoreBackup(JSON.parse(previous));
  } catch (error) {
    toast(error.message);
  }
}
