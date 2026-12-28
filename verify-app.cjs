const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const html = fs
  .readFileSync('index.html', 'utf8')
  .replace(
    '<link rel="stylesheet" href="./styles.css">',
    () => '<style>' + fs.readFileSync('styles.css', 'utf8') + '</style>',
  )
  .replace(
    /<script src="\.\/(storage|app)\.js"><\/script>/g,
    (_, name) => '<script>' + fs.readFileSync(name + '.js', 'utf8') + '</script>',
  );
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
assert.match(html, /\.notes-list \.card\.empty-state\{[^}]*padding:20px 22px/);
assert.match(html, /:root\[data-theme="glass"\] \.bottom \.nav\.active\{[^}]*box-shadow:none!important/);
assert.match(html, /class="tasks-card home-task-card"[^>]*onclick="show\('tasks',true\)"/);
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const store = new Map([['prilozhuhaData', JSON.stringify({ tasks: ['Старая задача'] })]]);
const makeElement = () => {
  const classes = new Set();
  return {
    innerHTML: '',
    textContent: '',
    value: '',
    dataset: {},
    style: {},
    className: '',
    append(child) {
      this.child = child;
    },
    classList: {
      add(...names) {
        names.forEach((name) => classes.add(name));
      },
      remove(...names) {
        names.forEach((name) => classes.delete(name));
      },
      toggle(name, force) {
        const on = force ?? !classes.has(name);
        on ? classes.add(name) : classes.delete(name);
        return on;
      },
      contains(name) {
        return classes.has(name);
      },
    },
    setAttribute(name, value) {
      this[name] = value;
    },
    querySelectorAll() {
      return [];
    },
    addEventListener() {},
    focus() {},
  };
};
function boot() {
  const elements = Object.fromEntries(ids.map((id) => [id, makeElement()]));
  const meta = makeElement();
  const buttons = Array.from({ length: 5 }, (_, i) =>
    Object.assign(makeElement(), {
      offsetWidth: 76,
      offsetLeft: 6 + i * 78,
      getBoundingClientRect() {
        return { left: this.offsetLeft, width: this.offsetWidth };
      },
    }),
  );
  buttons[0].classList.add('active');
  const drop = Object.assign(makeElement(), { offsetWidth: 76 }),
    navHandlers = {},
    nav = {
      classList: makeElement().classList,
      querySelector: (selector) =>
        selector === '.nav-drop' ? drop : buttons.find((button) => button.classList.contains('active')),
      querySelectorAll: () => buttons,
      getBoundingClientRect: () => ({ left: 0, width: 400 }),
      addEventListener: (type, fn) => {
        navHandlers[type] = fn;
      },
      setPointerCapture() {},
    };
  let pendingTimer;
  const context = {
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    document: {
      createElement: makeElement,
      documentElement: { dataset: {} },
      querySelector: (s) => (s.startsWith('meta') ? meta : s === '.bottom' ? nav : null),
      querySelectorAll: (s) =>
        s === '.bottom .nav'
          ? buttons
          : s === '.screen'
            ? ['home', 'tasks', 'finance', 'insights', 'notes'].map((id) => elements[id])
            : [],
      getElementById: (id) => elements[id] ?? (elements[id] = makeElement()),
      addEventListener() {},
    },
    navigator: {},
    Intl,
    Date,
    Math,
    Number,
    Array,
    String,
    JSON,
    console,
    confirm: () => true,
    setTimeout: (fn) => ((pendingTimer = fn), 1),
    requestAnimationFrame: (fn) => fn(),
    clearTimeout() {},
  };
  Object.assign(context, elements);
  context.window = context;
  context.addEventListener = () => {};
  context.scrollTo = () => {};
  vm.createContext(context);
  scripts.forEach((code) => vm.runInContext(code, context));
  return {
    c: context,
    e: elements,
    meta,
    buttons,
    drop,
    nav,
    navHandlers,
    flushTimer: () => pendingTimer?.(),
  };
}
let { c, e, meta, buttons, drop, nav, navHandlers, flushTimer } = boot();
const data = vm.runInContext('data', c);
assert.match(
  e.homeTasks.innerHTML,
  /class="task-toggle"[^>]*onclick="event\.stopPropagation\(\);doneTask\(0\)"/,
);
c.doneTask(0);
assert.equal(data.tasks[0].done, true);
assert.match(e.homeTasks.innerHTML, /aria-pressed="true"/);
c.doneTask(0);
c.show('tasks', true);
assert.equal(e.tasks.classList.contains('active'), true);
assert.equal(e.tasks.classList.contains('instant-entry'), true);
c.show('home');
assert.equal(e.tasks.classList.contains('instant-entry'), false);
let sheetFocuses = 0;
e.modalContent.focus = () => {
  sheetFocuses++;
};
for (const open of [() => c.openGoal(), () => c.openOperation(), () => c.addTask(), () => c.openNote()])
  open();
assert.equal(sheetFocuses, 4);
assert.equal(e.insightBalance.textContent, '0 ₽');
assert.match(e.notesList.innerHTML, /Заметок пока нет/);
c.show('notes');
assert.equal(e.notes.classList.contains('active'), true);
assert.equal(buttons[4].classList.contains('active'), true);
assert.equal(drop.style.transform, 'translate3d(318px,0,0)');
c.show('tasks');
assert.equal(buttons[1].classList.contains('active'), true);
assert.equal(drop.style.transform, 'translate3d(84px,0,0)');
c.show('home');
navHandlers.pointerdown({ button: 0, pointerId: 1, clientX: 40, target: { closest: () => buttons[0] } });
navHandlers.pointermove({ pointerId: 1, clientX: 350, cancelable: true, preventDefault() {} });
assert.equal(drop.classList.contains('dragging'), true);
assert.equal(nav.classList.contains('dragging'), true);
assert.equal(buttons[4].classList.contains('preview'), true);
navHandlers.pointerup({ pointerId: 1, clientX: 350 });
assert.equal(buttons[4].classList.contains('active'), true);
assert.equal(drop.classList.contains('dragging'), false);
assert.equal(nav.classList.contains('dragging'), false);
assert.equal(buttons[4].classList.contains('preview'), false);
c.openSheet();
assert.equal(e.modal.classList.contains('show'), true);
c.closeModal();
assert.equal(e.modal.classList.contains('closing'), true);
flushTimer();
assert.equal(e.modal.classList.contains('show'), false);
e.noteTitle = { value: 'Идея' };
e.noteBody = { value: 'Снять видео' };
c.noteTitle = e.noteTitle;
c.noteBody = e.noteBody;
c.saveNote(-1);
assert.equal(data.notes.length, 1);
assert.match(e.notesList.innerHTML, /Снять видео/);
c.noteTitle.value = 'Новая идея';
c.saveNote(0);
assert.equal(data.notes[0].title, 'Новая идея');
c.deleteNote(0);
assert.equal(data.notes.length, 0);
e.toast.child.onclick();
assert.equal(data.notes[0].title, 'Новая идея');
c.deleteNote(0);
data.operations.push(
  { name: 'Доход', amount: 1500, type: 'plus', date: new Date().toISOString() },
  { name: 'Расход', amount: 250, type: 'minus', date: new Date().toISOString() },
);
c.save();
assert.equal(e.insightIncome.textContent, `+${new Intl.NumberFormat('ru-RU').format(1500)} ₽`);
assert.equal(e.insightBalance.textContent, `${new Intl.NumberFormat('ru-RU').format(1250)} ₽`);
data.goals.push({ name: 'Камера', price: 2000, saved: 0, balanceFunded: 0 });
c.mamount = { value: '300' };
c.goalSource = 'other';
c.saveGoalMovement(0, 'deposit');
assert.equal(data.goals[0].saved, 300);
assert.equal(c.getBalance(), 1250);
c.mamount.value = '100';
c.saveGoalMovement(0, 'withdraw');
assert.equal(c.getBalance(), 1250);
c.goalSource = 'balance';
c.mamount.value = '200';
c.saveGoalMovement(0, 'deposit');
assert.equal(c.getBalance(), 1050);
c.deleteGoal(0);
assert.equal(c.getBalance(), 1250);
const initialTasks = data.tasks.length;
e.newTaskName = { value: 'Тестовая задача' };
e.newTaskDate = { value: '' };
c.saveTask();
assert.equal(data.tasks.length, initialTasks + 1);
const taskIndex = data.tasks.length - 1;
c.doneTask(taskIndex);
assert.equal(data.tasks[taskIndex].done, true);
c.doneTask(taskIndex);
assert.equal(data.tasks[taskIndex].done, false);
c.removeTask(taskIndex);
assert.equal(data.tasks.length, initialTasks);
c.gname = { value: 'Новая цель' };
c.gprice = { value: '1000' };
c.gdate = { value: '' };
c.saveGoal();
assert.equal(data.goals.length, 1);
c.oname = { value: 'Подработка' };
c.oamount = { value: '500' };
c.ocategory = { value: 'Работа' };
c.oicon = { value: '+' };
c.opType = 'plus';
c.saveOperation();
assert.equal(c.getBalance(), 1750);
for (const period of ['week', 'month', 'season', 'year', 'all'])
  assert.doesNotThrow(() => c.setChartPeriod(period));
e.profileNickname = { value: 'Тест' };
c.document.querySelector = (s) => (s.startsWith('meta') ? meta : { value: 'glass' });
c.saveProfile();
assert.equal(c.document.documentElement.dataset.theme, 'glass');
assert.equal(meta.content, '#DCE7F5');
const persisted = boot();
assert.equal(persisted.c.profileSettings.theme, 'glass');
assert.equal(vm.runInContext('data', persisted.c).operations.length, 5);
store.set('prilozhuhaData', 'invalid JSON');
assert.doesNotThrow(() => boot());
console.log(
  'PASS: home task card opens tasks instantly, home checkbox toggles completion, navigation, sheets, and data flows',
);

assert.equal(c.parseAmount('12,50'), 12.5);
assert.ok(Number.isNaN(c.parseAmount('1.234')));
assert.throws(() =>
  c.validateBackup({ version: 1, data: { tasks: [], operations: [], goals: [], notes: [null] } }),
);
assert.match(c.calendarDayDetails('2026-03-03', 'Дата'), /addTask\('2026-03-03'\)/);
store.delete('prilozhuhaData');
const fresh = boot();
assert.equal(vm.runInContext('data.tasks.length', fresh.c), 0);
fresh.c.restoreBackup({
  version: 1,
  data: { tasks: ['Старая', { text: 'Важная', dueDate: '2000-01-02' }], goals: [], operations: [] },
});
fresh.e.taskFilter.value = 'late';
fresh.c.render();
assert.match(fresh.e.taskList.innerHTML, /Важная/);
assert.doesNotMatch(fresh.e.taskList.innerHTML, /Старая/);
fresh.c.undoImport();
assert.equal(vm.runInContext('data.tasks.length', fresh.c), 0);
console.log('PASS: filters, dates, backup validation, rollback, migration, decimal input');
