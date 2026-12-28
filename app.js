function orderedTasks() {
  return data.tasks
    .map((task, index) => ({ task, index }))
    .sort(
      (a, b) =>
        Number(taskDone(a.task)) - Number(taskDone(b.task)) ||
        (a.task.dueDate || '9999-12-31').localeCompare(b.task.dueDate || '9999-12-31'),
    );
}

function matchesTask({ task }) {
  const today = localDateKey(new Date());
  if (!taskFilter.value) return true;
  if (taskDone(task)) return taskFilter.value === 'done';
  if (!task.dueDate) return taskFilter.value === 'open';
  if (task.dueDate === today) return taskFilter.value === 'today';
  return taskFilter.value === (task.dueDate < today ? 'late' : 'future');
}

function matchesSearch(field, ...values) {
  return values.join(' ').toLowerCase().includes(field.value.trim().toLowerCase());
}

function renderHistory() {
  financeOperations.innerHTML =
    data.operations
      .filter((op) => matchesSearch(ledgerSearch, op.name, op.category))
      .map(operationCard)
      .join('') ||
    '<div class="empty-state">' + (ledgerSearch.value ? 'Ничего не найдено' : 'Операций пока нет') + '</div>';
}

function render() {
  homeTasks.innerHTML = orderedTasks()
    .slice(0, 3)
    .map(({ task: t, index: i }) => {
      const text = taskText(t),
        done = taskDone(t),
        subs = taskSubtasks(t),
        due = taskDue(t);
      return `<div class="${done ? 'task-entry completed' : 'task-entry'}"><div class="task-row"><button type="button" class="task-toggle" aria-label="${done ? 'Вернуть задачу в работу' : 'Отметить задачу выполненной'}: ${esc(text)}" aria-pressed="${done}" onclick="event.stopPropagation();doneTask(${i})"></button><span class="task-text">${esc(text)}</span></div>${due ? `<div class="task-preview-meta ${due.overdue ? 'overdue' : ''}">${due.label}</div>` : ''}${subs.length ? `<div class="task-preview-meta">${subs.filter(subtaskDone).length} из ${subs.length} подзадач</div>` : ''}</div>`;
    })
    .join('');
  if (!data.tasks.length)
    homeTasks.innerHTML = '<div class="empty-state">Добавь первую задачу кнопкой выше</div>';
  const completed = data.tasks.filter(taskDone).length;
  taskCount.textContent = completed + ' из ' + data.tasks.length;
  completionBar.style.width = (data.tasks.length ? (completed / data.tasks.length) * 100 : 0) + '%';
  taskList.innerHTML = orderedTasks()
    .filter(matchesTask)
    .map(({ task: t, index: i }) => {
      const text = taskText(t),
        done = taskDone(t),
        subs = taskSubtasks(t),
        due = taskDue(t);
      return `<div class="task-entry ${done ? 'completed' : ''}" data-i="${i}"><div class="task-main"><div class="task-body"><div class="task-name">${esc(text)}</div>${due ? `<div class="task-meta ${due.overdue ? 'overdue' : ''}">${due.label}</div>` : ''}${subs.length ? `<div class="task-meta">${subs.filter(subtaskDone).length} из ${subs.length} подзадач</div>` : ''}</div><span class="task-actions"><button class="action delete" aria-label="Удалить задачу" onclick="removeTask(${i})">×</button><button class="action done" aria-label="Изменить выполнение" onclick="doneTask(${i})">✓</button><button class="action edit" aria-label="Изменить название" onclick="editTask(${i})">⌕</button></span></div>${subs.length ? `<div class="subtasks">${subs.map((s, j) => `<button class="subtask-row" aria-pressed="${subtaskDone(s)}" onclick="toggleSubtask(${i},${j})"><span class="subtask-check ${subtaskDone(s) ? 'checked' : ''}">${subtaskDone(s) ? '✓' : ''}</span><span class="subtask-text ${subtaskDone(s) ? 'checked' : ''}">${esc(subtaskText(s))}</span></button>`).join('')}</div>` : ''}<button class="subtask-add" onclick="addSubtask(${i})">＋ Добавить подзадачу</button></div>`;
    })
    .join('');
  if (!taskList.innerHTML) taskList.innerHTML = '<div class="empty-state">Здесь пока нет задач</div>';
  goals.innerHTML = data.goals
    .slice(0, 1)
    .map((g, i) => {
      let price = Number(g.price) || 0,
        saved = Number(g.saved) || 0,
        pct = price ? Math.min(100, (saved / price) * 100) : 0,
        complete = price > 0 && saved >= price;
      return `<div class="${complete ? 'goal-complete' : ''}"><div class="goal-name-row"><div class="goal">${complete ? '✓' : '•'} ${esc(g.name)}</div><button class="goal-delete" aria-label="Удалить цель: ${esc(g.name)}" onclick="deleteGoal(${i})"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"/></svg></button></div><div class="goal-money">${fmt(saved)} / ${fmt(price)} ₽${complete ? ' · достигнута' : ''}</div><div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div></div>`;
    })
    .join('');
  const balance = getBalance();
  balanceAmount.textContent = `${balance < 0 ? '−' : ''}${fmt(Math.abs(balance))} ₽`;
  financeGoals.innerHTML =
    data.goals.map((g, i) => goalCard(g, i)).join('') ||
    '<div class="empty-state">Пока нет целей. Добавь цель, чтобы видеть план накоплений.</div>';
  renderHistory();
  renderChart();
  renderInsights();
  renderNotes();
}
function esc(s) {
  return String(s).replace(
    /[&<>"']/g,
    (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m],
  );
}
function fmt(n) {
  return Number(n).toLocaleString('ru-RU');
}
function getBalance() {
  return data.operations.reduce(
    (total, o) => total + (o.type === 'plus' ? Number(o.amount) || 0 : -(Number(o.amount) || 0)),
    0,
  );
}
let chartSeries = [],
  selectedChartPeriod = 'week';
function chartDateLabel(date, index) {
  if (!date) return `Операция ${index + 1}`;
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime())
    ? `Операция ${index + 1}`
    : new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(parsed);
}
function seasonInfo(now) {
  const month = now.getMonth(),
    year = now.getFullYear();
  if (month === 11) return { label: 'Зима', start: new Date(year, 11, 1) };
  if (month <= 1) return { label: 'Зима', start: new Date(year - 1, 11, 1) };
  if (month <= 4) return { label: 'Весна', start: new Date(year, 2, 1) };
  if (month <= 7) return { label: 'Лето', start: new Date(year, 5, 1) };
  return { label: 'Осень', start: new Date(year, 8, 1) };
}
function chartPeriodInfo(period, now) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'week')
    return { label: 'Неделя', start: new Date(now.getTime() - 7 * 86400000), axis: '7 дней назад' };
  if (period === 'month')
    return { label: 'Месяц', start: new Date(now.getTime() - 30 * 86400000), axis: '30 дней назад' };
  if (period === 'season') {
    const season = seasonInfo(now);
    return { label: season.label, start: season.start, axis: chartDateLabel(season.start, 0) };
  }
  if (period === 'year') return { label: 'Год', start: new Date(now.getFullYear(), 0, 1), axis: '1 янв.' };
  return { label: 'Всё', start: null, axis: 'Начало' };
}
function setChartPeriod(period) {
  selectedChartPeriod = period;
  renderChart();
}
function renderChart() {
  const svg = document.getElementById('balanceChart'),
    total = getBalance(),
    now = new Date(),
    period = chartPeriodInfo(selectedChartPeriod, now),
    day = 86400000;
  chartBalance.textContent = `${total < 0 ? '−' : ''}${fmt(Math.abs(total))} ₽`;
  const season = seasonInfo(now);
  seasonPeriodLabel.textContent = season.label;
  document.querySelectorAll('.chart-period').forEach((button) => {
    const active = button.dataset.period === selectedChartPeriod;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const indexed = data.operations.map((op, index) => ({
    op,
    index,
    time: op.date ? Date.parse(op.date) : NaN,
  }));
  const dated = indexed
    .filter((item) => Number.isFinite(item.time))
    .sort((a, b) => a.time - b.time || b.index - a.index);
  const undated = indexed.filter((item) => !Number.isFinite(item.time)).reverse();
  let ordered;
  if (selectedChartPeriod === 'all') {
    const earliestKnown = dated.length ? dated[0].time : now.getTime() - Math.max(7, undated.length) * day;
    ordered = [
      ...undated.map((item, index) => ({
        ...item,
        time: earliestKnown - (undated.length - index) * day,
        label: 'Без даты',
      })),
      ...dated,
    ];
  } else
    ordered = dated
      .filter((item) => item.time >= period.start.getTime() && item.time <= now.getTime())
      .map((item) => ({ ...item, label: chartDateLabel(item.op.date, item.index) }));
  const net = ordered.reduce(
      (sum, item) => sum + (item.op.type === 'plus' ? 1 : -1) * (Number(item.op.amount) || 0),
      0,
    ),
    opening = total - net,
    lastOperation = ordered[ordered.length - 1],
    lastDelta = lastOperation
      ? (lastOperation.op.type === 'plus' ? 1 : -1) * (Number(lastOperation.op.amount) || 0)
      : 0,
    balanceBeforeLast = total - lastDelta,
    changePct = lastDelta
      ? (Math.abs(lastDelta) / (Math.abs(balanceBeforeLast) || Math.abs(lastDelta))) * 100
      : 0;
  chartTrend.className = `chart-trend ${lastDelta > 0 ? 'up' : lastDelta < 0 ? 'down' : 'flat'}`;
  chartTrend.textContent = `${lastDelta > 0 ? '↑' : lastDelta < 0 ? '↓' : '→'} ${new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(changePct)}%`;
  chartTrend.title = 'Изменение от последней операции за выбранный период';
  chartTrend.setAttribute(
    'aria-label',
    lastDelta > 0
      ? `Последний доход увеличил баланс на ${chartTrend.textContent.slice(2)}`
      : lastDelta < 0
        ? `Последний расход уменьшил баланс на ${chartTrend.textContent.slice(2)}`
        : 'За период нет изменений баланса',
  );
  if (!data.operations.length) {
    chartSeries = [];
    svg.setAttribute('aria-label', `Операций пока нет. Общий баланс ${fmt(total)} рублей.`);
    svg.innerHTML =
      '<line class="chart-grid" x1="18" y1="94" x2="302" y2="94"/><text class="chart-empty" x="160" y="54" text-anchor="middle">Добавь доход или расход</text><text class="chart-axis" x="160" y="70" text-anchor="middle">здесь появится динамика баланса</text>';
    chartDetail.textContent = 'Баланс сейчас: 0 ₽ · Пока нет операций.';
    return;
  }
  const startTime = period.start
      ? period.start.getTime()
      : ordered.length
        ? Math.min(ordered[0].time, now.getTime() - day)
        : now.getTime() - 7 * day,
    endTime = Math.max(startTime + 1, now.getTime());
  chartSeries = [
    { kind: 'start', balance: opening, time: startTime, label: period.axis, name: 'Баланс в начале периода' },
  ];
  let running = opening;
  ordered.forEach((item) => {
    const { op, index, time, label } = item,
      amount = Number(op.amount) || 0;
    running += op.type === 'plus' ? amount : -amount;
    chartSeries.push({
      kind: 'operation',
      balance: running,
      time,
      op,
      index,
      label: label || chartDateLabel(op.date, index),
      name: op.name || 'Операция',
    });
  });
  chartSeries.push({
    kind: 'current',
    balance: total,
    time: now.getTime(),
    label: 'Сейчас',
    name: 'Текущий баланс',
  });
  const values = chartSeries.map((point) => point.balance);
  let min = Math.min(...values),
    max = Math.max(...values);
  if (min === max) {
    const pad = Math.max(1, Math.abs(min) * 0.05);
    min -= pad;
    max += pad;
  } else {
    const pad = (max - min) * 0.1;
    min -= pad;
    max += pad;
  }
  const left = 18,
    right = 302,
    top = 12,
    bottom = 92,
    range = endTime - startTime;
  chartSeries = chartSeries.map((point) => ({
    ...point,
    x: left + Math.max(0, Math.min(1, (point.time - startTime) / range)) * (right - left),
    y: bottom - ((point.balance - min) / (max - min)) * (bottom - top),
  }));
  const grid = [0.25, 0.5, 0.75]
    .map((f) => {
      const y = top + (bottom - top) * f;
      return `<line class="chart-grid" x1="${left}" y1="${y}" x2="${right}" y2="${y}"/>`;
    })
    .join('');
  const path = chartSeries
    .map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
    .join(' ');
  const marks = chartSeries
    .map(
      (point, index) =>
        `<g class="chart-point" data-index="${index}" tabindex="0" role="button" aria-label="${point.kind === 'start' ? `${esc(point.label)}: ${fmt(point.balance)} рублей` : point.kind === 'current' ? `Текущий баланс: ${fmt(point.balance)} рублей` : `${esc(point.label)}; баланс ${fmt(point.balance)} рублей`}"><circle class="chart-hit" cx="${point.x}" cy="${point.y}" r="10"/><circle class="chart-dot" cx="${point.x}" cy="${point.y}" r="3.5"/></g>`,
    )
    .join('');
  const firstLabel = period.axis,
    lastLabel = chartDateLabel(now.toISOString(), 0);
  svg.setAttribute(
    'aria-label',
    `Изменение баланса за период «${period.label}» по ${ordered.length} операциям. Текущий баланс ${fmt(total)} рублей.`,
  );
  svg.innerHTML = `${grid}<line id="chartCrosshair" class="chart-crosshair" x1="${right}" y1="${top}" x2="${right}" y2="${bottom}" visibility="hidden"/><path class="chart-line" d="${path}"/>${marks}<text class="chart-axis" x="${left}" y="111" text-anchor="start">${esc(firstLabel)}</text><text class="chart-axis" x="${right}" y="111" text-anchor="end">${esc(lastLabel)}</text>`;
  svg.querySelectorAll('.chart-point').forEach((point) => {
    const select = () => showChartPoint(Number(point.dataset.index));
    point.addEventListener('click', select);
    point.addEventListener('pointerenter', select);
    point.addEventListener('focus', select);
    point.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select();
      }
    });
  });
  showChartPoint(chartSeries.length - 1);
  if (!ordered.length)
    chartDetail.textContent = `За период «${period.label}» операций нет · баланс ${fmt(total)} ₽`;
}
function showChartPoint(index) {
  const point = chartSeries[index];
  if (!point) return;
  document
    .querySelectorAll('.chart-point')
    .forEach((item, i) => item.classList.toggle('selected', i === index));
  const crosshair = document.getElementById('chartCrosshair');
  if (crosshair) {
    crosshair.setAttribute('x1', point.x);
    crosshair.setAttribute('x2', point.x);
    crosshair.setAttribute('visibility', 'visible');
  }
  if (point.kind === 'start') {
    chartDetail.textContent = `${point.name}: ${fmt(point.balance)} ₽`;
    return;
  }
  if (point.kind === 'current') {
    chartDetail.textContent = `Текущий общий баланс: ${fmt(point.balance)} ₽`;
    return;
  }
  const op = point.op,
    sign = op.type === 'plus' ? '+' : '−',
    date = op.date ? `${chartDateLabel(op.date, point.index)} · ` : '';
  chartDetail.textContent = `${date}${op.icon || ''} ${op.name || 'Операция'} · ${sign}${fmt(op.amount)} ₽${op.category ? ' · ' + op.category : ''} · баланс после операции: ${fmt(point.balance)} ₽`;
}
function goalCard(g, i) {
  let price = Number(g.price) || 0,
    saved = Number(g.saved) || 0,
    pct = price ? Math.min(100, (saved / price) * 100) : 0,
    remaining = Math.max(0, price - saved),
    complete = price > 0 && saved >= price,
    date =
      g.date && Number.isFinite(Date.parse(`${g.date}T00:00:00`)) ? new Date(`${g.date}T00:00:00`) : null,
    today = new Date();
  today.setHours(0, 0, 0, 0);
  let days = date ? Math.max(1, Math.ceil((date - today) / 86400000)) : 0,
    daily = date ? Math.ceil(remaining / days) : 0,
    dateText = date
      ? `До ${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)}`
      : 'Без срока',
    savingText = complete
      ? 'Цель достигнута 🎉'
      : date
        ? date < today
          ? 'Срок прошёл'
          : `Откладывай ${fmt(daily)} ₽ в день`
        : `Осталось ${fmt(remaining)} ₽`;
  return `<div class="finance-goal ${complete ? 'finance-goal-complete' : ''}"><div class="finance-goal-heading"><span class="finance-goal-emoji">${esc(g.icon || '🎯')}</span><div class="finance-goal-name">${esc(g.name)}<div class="finance-goal-date">${dateText}</div></div><strong>${Math.round(pct)}%</strong><button class="goal-delete" aria-label="Удалить цель: ${esc(g.name)}" onclick="deleteGoal(${i})"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"/></svg></button></div><div class="goal-money">${fmt(saved)} из ${fmt(price)} ₽ · осталось ${fmt(remaining)} ₽</div><div class="progress"><div class="progress-fill" style="width:${pct}%"></div></div><div class="daily-saving">${savingText}</div><div class="goal-tools">${complete ? '' : `<button class="deposit-button" onclick="openGoalMovement(${i},'deposit')">＋ Отложить</button>`}<button class="withdraw-button" onclick="openGoalMovement(${i},'withdraw')">↗ Вернуть в баланс</button></div></div>`;
}
function deleteGoal(index) {
  const goal = data.goals[index];
  if (!goal) return;
  const saved = Number(goal.saved) || 0,
    refund =
      Math.min(saved, Math.max(0, Number(goal.balanceFunded) || 0)) > 0
        ? ` ${fmt(Math.min(saved, Number(goal.balanceFunded)))} ₽ вернутся в общий баланс.`
        : ' ';
  if (!confirm(`Удалить цель «${goal.name}»?${refund}`)) return;
  if ((Number(goal.balanceFunded) || 0) > 0)
    data.operations.unshift({
      name: `Возврат при удалении цели «${goal.name}»`,
      amount: Math.min(saved, Number(goal.balanceFunded) || 0),
      type: 'plus',
      category: 'Возврат из цели',
      icon: '↩️',
      date: new Date().toISOString(),
    });
  data.goals.splice(index, 1);
  if (!save()) return;
  toast('Цель удалена');
}
function operationCard(o) {
  return `<div class="finance-operation"><span class="operation-icon">${esc(o.icon || (o.type === 'minus' ? '🛍️' : '💵'))}</span><div class="operation-info"><div class="operation-name">${esc(o.name || 'Операция')}</div><div class="operation-category">${esc(o.category || 'Без категории')}</div></div><div class="operation-amount ${o.type === 'minus' ? 'minus' : 'plus'}">${o.type === 'minus' ? '−' : '+'}${fmt(o.amount)} ₽</div></div>`;
}
function moveNavDrop() {
  const nav = document.querySelector('.bottom'),
    active = nav?.querySelector('.nav.active'),
    drop = nav?.querySelector('.nav-drop');
  if (!active || !drop) return;
  drop.style.width = `${active.offsetWidth}px`;
  drop.style.transform = `translate3d(${active.offsetLeft}px,0,0)`;
}
function initNavDrag() {
  const nav = document.querySelector('.bottom'),
    drop = nav?.querySelector('.nav-drop');
  if (!nav || !drop) return;
  const tabs = ['home', 'tasks', 'finance', 'insights', 'notes'];
  let start = null,
    suppressClick = false;
  nav.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('.nav') === null) return;
    start = { id: event.pointerId, x: event.clientX, dragging: false };
  });
  const nearestTab = (clientX) =>
    [...nav.querySelectorAll('.nav')].reduce(
      (best, button, index) => {
        const box = button.getBoundingClientRect(),
          distance = Math.abs(clientX - (box.left + box.width / 2));
        return distance < best.distance ? { index, distance } : best;
      },
      { index: 0, distance: Infinity },
    ).index;
  nav.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.id) return;
    if (!start.dragging && Math.abs(event.clientX - start.x) < 9) return;
    if (!start.dragging) {
      start.dragging = true;
      nav.setPointerCapture?.(event.pointerId);
      nav.classList.add('dragging');
      drop.classList.add('dragging');
    }
    const box = nav.getBoundingClientRect(),
      half = drop.offsetWidth / 2,
      x = Math.max(0, Math.min(box.width - drop.offsetWidth, event.clientX - box.left - half));
    drop.style.transform = `translate3d(${x}px,0,0)`;
    nav
      .querySelectorAll('.nav')
      .forEach((button, index) => button.classList.toggle('preview', index === nearestTab(event.clientX)));
    if (event.cancelable) event.preventDefault();
  });
  const finish = (event, cancel = false) => {
    if (!start || event.pointerId !== start.id) return;
    const dragged = start.dragging;
    start = null;
    if (!dragged) return;
    drop.classList.remove('dragging');
    nav.classList.remove('dragging');
    nav.querySelectorAll('.nav').forEach((button) => button.classList.remove('preview'));
    if (cancel) {
      moveNavDrop();
      return;
    }
    suppressClick = true;
    setTimeout(() => {
      suppressClick = false;
    }, 0);
    show(tabs[nearestTab(event.clientX)]);
  };
  nav.addEventListener('pointerup', (event) => finish(event));
  nav.addEventListener('pointercancel', (event) => finish(event, true));
  nav.addEventListener(
    'click',
    (event) => {
      if (suppressClick) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}
function show(id, instant = false) {
  const target = document.getElementById(id);
  if (!target) return;
  document.querySelectorAll('.screen').forEach((screen) => {
    screen.classList.toggle('active', screen === target);
    screen.classList.toggle('instant-entry', instant && screen === target);
  });
  const activeIndex = { home: 0, tasks: 1, finance: 2, insights: 3, notes: 4 }[id];
  document.querySelectorAll('.bottom .nav').forEach((button, index) => {
    const active = index === activeIndex;
    button.classList.toggle('active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  const drop = document.querySelector('.nav-drop');
  if (instant) drop?.classList.add('instant');
  moveNavDrop();
  if (instant && drop) {
    void drop.offsetWidth;
    requestAnimationFrame(() => drop.classList.remove('instant'));
  }
  window.scrollTo(0, 0);
}
function openGoal() {
  const icons = ['🎯', '💰', '🏠', '🚗', '✈️', '🎓', '🎮', '📱', '💻', '🚲', '🎁', '⭐'];
  window.selectedGoalIcon = '🎯';
  modalContent.innerHTML = `<h3>Новая цель</h3><div class="field"><label>Название</label><input id="gname" placeholder="Например, велосипед"></div><div class="field"><label>Нужно накопить, ₽</label><input id="gprice" type="number" min="1" step="1" placeholder="20000"></div><div class="field"><label>Иконка</label><div class="goal-icon-picker">${icons.map((icon, index) => `<button type="button" class="goal-icon-choice ${index === 0 ? 'selected' : ''}" aria-label="Иконка ${icon}" aria-pressed="${index === 0}" onclick="selectGoalIcon('${icon}',this)">${icon}</button>`).join('')}</div></div><div class="field"><label>К какой дате накопить</label><input id="gdate" type="date"></div><div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveGoal()">Добавить</button></div>`;
  openSheet();
}
function selectGoalIcon(icon, button) {
  window.selectedGoalIcon = icon;
  document.querySelectorAll('.goal-icon-choice').forEach((choice) => {
    const selected = choice === button;
    choice.classList.toggle('selected', selected);
    choice.setAttribute('aria-pressed', String(selected));
  });
}
function saveGoal() {
  let name = gname.value.trim(),
    price = +gprice.value,
    date = gdate.value,
    icon = window.selectedGoalIcon || '🎯';
  if (!name || !Number.isFinite(price) || price <= 0) {
    toast('Укажи название и сумму больше нуля');
    return;
  }
  data.goals.push({ name, price, saved: 0, balanceFunded: 0, date, icon });
  if (!save()) return;
  closeModal();
  toast('Цель добавлена');
}
function openOperation(type = 'minus') {
  const categories =
    type === 'minus'
      ? ['Еда', 'Транспорт', 'Покупки', 'Здоровье', 'Учёба', 'Развлечения', 'Другое']
      : ['Зарплата', 'Подарок', 'Подработка', 'Возврат', 'Другое'];
  modalContent.innerHTML = `<h3>${type === 'minus' ? 'Новый расход' : 'Новый доход'}</h3><div class="field"><label>Наименование</label><input id="oname" placeholder="Например, обед"></div><div class="field"><label>Сумма, ₽</label><input id="oamount" type="text" inputmode="decimal" placeholder="500,00"></div><div class="field"><label>Категория</label><select id="ocategory">${categories.map((c) => `<option>${c}</option>`).join('')}</select></div><div class="field"><label>Иконка (эмодзи)</label><input id="oicon" maxlength="8" placeholder="${type === 'minus' ? '🛍️' : '💵'}"></div><div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveOperation()">Добавить</button></div>`;
  window.opType = type;
  openSheet();
}
function parseAmount(input) {
  const value = input.trim().replace(',', '.');
  return /^\d+(?:\.\d{1,2})?$/.test(value) ? Number(value) : NaN;
}
function saveOperation() {
  let name = oname.value.trim(),
    amount = parseAmount(oamount.value),
    category = ocategory.value,
    icon = oicon.value.trim() || (window.opType === 'minus' ? '🛍️' : '💵');
  if (!name || !Number.isFinite(amount) || amount <= 0) {
    toast('Укажи название и сумму больше нуля');
    return;
  }
  ledgerSearch.value = '';
  data.operations.unshift({
    name,
    amount,
    type: window.opType,
    category,
    icon,
    date: new Date().toISOString(),
  });
  if (!save()) return;
  closeModal();
  toast(window.opType === 'minus' ? 'Расход добавлен' : 'Доход добавлен');
}
function openGoalMovement(index, kind) {
  let g = data.goals[index],
    deposit = kind === 'deposit';
  modalContent.innerHTML = `<h3>${deposit ? 'Пополнить цель' : 'Вернуть деньги'}</h3><div class="field"><label>Цель</label><input value="${esc(g.name)}" disabled></div><div class="field"><label>Сумма, ₽</label><input id="mamount" type="number" min="1" max="${deposit ? '' : Number(g.saved) || 0}" step="1" inputmode="decimal" placeholder="1000"></div>${deposit ? `<div class="field"><label>Откуда взять деньги</label><div class="type-buttons"><button id="sourceBalance" class="selected" onclick="setGoalSource('balance')">Из баланса</button><button id="sourceOther" onclick="setGoalSource('other')">Другой источник</button></div><div class="hint" id="sourceHint">Сумма спишется с общего баланса.</div></div>` : '<div class="hint">Сумма будет добавлена обратно в общий баланс.</div>'}<div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveGoalMovement(${index},'${kind}')">${deposit ? 'Отложить' : 'Вернуть'}</button></div>`;
  window.goalSource = 'balance';
  openSheet();
}
function setGoalSource(source) {
  window.goalSource = source;
  sourceBalance.classList.toggle('selected', source === 'balance');
  sourceOther.classList.toggle('selected', source === 'other');
  sourceHint.textContent =
    source === 'balance'
      ? 'Сумма спишется с общего баланса.'
      : 'Укажи пополнение из другого источника: общий баланс не изменится.';
}
function saveGoalMovement(index, kind) {
  let goal = data.goals[index],
    amount = Number(mamount.value);
  if (!Number.isFinite(amount) || amount <= 0) {
    toast('Укажи сумму больше нуля');
    return;
  }
  if (kind === 'deposit') {
    if (window.goalSource === 'balance' && amount > getBalance()) {
      toast('На общем балансе недостаточно средств');
      return;
    }
    goal.saved = (Number(goal.saved) || 0) + amount;
    if (window.goalSource === 'balance') goal.balanceFunded = (Number(goal.balanceFunded) || 0) + amount;
    if (window.goalSource === 'balance')
      data.operations.unshift({
        name: `В цель «${goal.name}»`,
        amount,
        type: 'minus',
        category: 'Накопления',
        icon: '🎯',
        date: new Date().toISOString(),
      });
  } else {
    if (amount > (Number(goal.saved) || 0)) {
      toast('В цели меньше средств, чем указано');
      return;
    }
    const credited = Math.min(amount, Math.max(0, Number(goal.balanceFunded) || 0));
    goal.saved = (Number(goal.saved) || 0) - amount;
    goal.balanceFunded = (Number(goal.balanceFunded) || 0) - credited;
    if (credited > 0)
      data.operations.unshift({
        name: `Из цели «${goal.name}»`,
        amount: credited,
        type: 'plus',
        category: 'Возврат из цели',
        icon: '↩️',
        date: new Date().toISOString(),
      });
  }
  if (!save()) return;
  closeModal();
  toast(kind === 'deposit' ? 'Цель пополнена' : 'Сумма снята с цели');
}
function profileInitial() {
  return Array.from(profileSettings.nickname)[0].toLocaleUpperCase('ru-RU');
}
function applyProfile() {
  document.documentElement.dataset.theme = profileSettings.theme;
  document.querySelector('meta[name="theme-color"]').content =
    profileSettings.theme === 'dark' ? '#000000' : profileSettings.theme === 'glass' ? '#DCE7F5' : '#F2F2F7';
  document.getElementById('profileName').textContent = profileSettings.nickname;
  document.getElementById('profileButton').textContent = profileInitial();
}
function openProfile() {
  modalContent.innerHTML = `<h3>Настройки профиля</h3><div class="profile-summary"><div class="profile-avatar">${esc(profileInitial())}</div><div><div class="profile-nickname">${esc(profileSettings.nickname)}</div><div class="profile-note">Твой личный профиль</div></div></div><form id="profileForm" onsubmit="event.preventDefault();saveProfile()"><div class="field"><label for="profileNickname">Никнейм</label><input id="profileNickname" name="nickname" maxlength="32" required autocomplete="nickname" value="${esc(profileSettings.nickname)}" placeholder="Как тебя называть?"></div><fieldset class="theme-options"><legend>Тема приложения</legend><div class="theme-choices"><label class="theme-choice"><input type="radio" name="profileTheme" value="light" ${profileSettings.theme === 'light' ? 'checked' : ''}>Светлая</label><label class="theme-choice"><input type="radio" name="profileTheme" value="dark" ${profileSettings.theme === 'dark' ? 'checked' : ''}>Тёмная</label><label class="theme-choice"><input type="radio" name="profileTheme" value="glass" ${profileSettings.theme === 'glass' ? 'checked' : ''}> ✨ Жидкое стекло</label></div></fieldset><p class="profile-note">Данные хранятся на этом устройстве. Сохрани копию, чтобы перенести их или восстановить.</p><div class="field"><button type="button" class="backup-button" onclick="exportData()">↓ Скачать копию данных</button><label class="backup-import" for="backupFile">↑ Восстановить из файла</label><input id="backupFile" type="file" accept=".json,application/json" onchange="importData(this)" hidden><button type="button" class="backup-button" onclick="undoImport()">Вернуть данные до импорта</button></div><div class="modal-actions"><button type="button" class="cancel" onclick="closeModal()">Отмена</button><button type="submit" class="save">Сохранить</button></div></form>`;
  openSheet();
}
function saveProfile() {
  const nickname = document.getElementById('profileNickname').value.trim(),
    theme = document.querySelector('input[name="profileTheme"]:checked')?.value;
  if (!nickname || Array.from(nickname).length > 32) {
    toast('Укажи никнейм до 32 символов');
    return;
  }
  if (!['light', 'dark', 'glass'].includes(theme)) return;
  const next = { nickname, theme };
  try {
    localStorage.setItem('prilozhuhaProfile', JSON.stringify(next));
  } catch {
    toast('Не удалось сохранить настройки');
    return;
  }
  profileSettings = next;
  applyProfile();
  closeModal();
  toast('Профиль сохранён');
}
let returnFocus;
function openSheet() {
  if (!modal.classList.contains('show') || modal.classList.contains('closing'))
    returnFocus = document.activeElement;
  const heading = modalContent.querySelector?.('h3');
  modalContent.setAttribute('aria-label', heading?.textContent || 'Календарь');
  const app = document.querySelector('.app');
  if (app) app.inert = true;
  modalContent.scrollTop = 0;
  clearTimeout(window.sheetCloseTimer);
  modal.classList.remove('closing');
  modal.classList.add('show');
  modalContent.focus({ preventScroll: true });
}
function closeModal() {
  if (!modal.classList.contains('show')) return;
  clearTimeout(window.sheetCloseTimer);
  const finish = () => {
    modal.classList.remove('show', 'closing');
    modalContent.classList.remove('calendar-modal');
    const app = document.querySelector('.app');
    if (app) app.inert = false;
    const target = returnFocus?.isConnected ? returnFocus : document.querySelector('.nav.active');
    target?.focus({ preventScroll: true });
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  modal.classList.add('closing');
  window.sheetCloseTimer = setTimeout(finish, 200);
}
function taskText(task) {
  return typeof task === 'string' ? task : String(task?.text || 'Без названия');
}
function taskDone(task) {
  return !!task && typeof task === 'object' && !!task.done;
}
function taskSubtasks(task) {
  return task && typeof task === 'object' && Array.isArray(task.subtasks) ? task.subtasks : [];
}
function subtaskText(subtask) {
  return typeof subtask === 'string' ? subtask : String(subtask?.text || '');
}
function subtaskDone(subtask) {
  return typeof subtask === 'object' && !!subtask.done;
}
function taskDue(task) {
  if (typeof task === 'string' || !task.dueDate) return null;
  const date = new Date(`${task.dueDate}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((date - today) / 86400000),
    done = taskDone(task),
    label =
      diff === 0
        ? 'Срок: сегодня'
        : diff === 1
          ? 'Срок: завтра'
          : `Срок: ${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)}`;
  return {
    label:
      diff < 0 && !done
        ? `Просрочена · ${new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(date)}`
        : label,
    overdue: diff < 0 && !done,
  };
}
function ensureTask(index) {
  let task = data.tasks[index];
  if (typeof task === 'string')
    task = data.tasks[index] = { text: task, dueDate: '', subtasks: [], done: false };
  if (!Array.isArray(task.subtasks)) task.subtasks = [];
  return task;
}
function addTask(date = '') {
  modalContent.classList.remove('calendar-modal');
  modalContent.innerHTML = `<h3>Новая задача</h3><div class="field"><label for="newTaskName">Название</label><input id="newTaskName" placeholder="Например, сделать домашнее задание"></div><div class="field"><label for="newTaskDate">Когда выполнить</label><input id="newTaskDate" type="date" value="${esc(date)}"></div><div class="field"><label>Подзадачи</label><div class="subtask-fields" id="newTaskSubtasks"></div><button class="subtask-add" onclick="addTaskSubtaskField()">＋ Добавить подзадачу</button></div><div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveTask()">Добавить</button></div>`;
  openSheet();
}
function addTaskSubtaskField(value = '') {
  const container = document.getElementById('newTaskSubtasks');
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'subtask-field';
  const input = document.createElement('input');
  input.className = 'subtask-input';
  input.placeholder = 'Название подзадачи';
  input.value = value;
  input.setAttribute('aria-label', 'Название подзадачи');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Удалить подзадачу');
  remove.onclick = () => row.remove();
  row.append(input, remove);
  container.append(row);
  input.focus();
}
function saveTask() {
  const name = document.getElementById('newTaskName').value.trim(),
    dueDate = document.getElementById('newTaskDate').value,
    subtasks = [...document.querySelectorAll('#newTaskSubtasks .subtask-input')]
      .map((input) => input.value.trim())
      .filter(Boolean)
      .map((text) => ({ text, done: false }));
  if (!name) {
    toast('Укажи название задачи');
    return;
  }
  taskFilter.value = '';
  data.tasks.push({ text: name, dueDate, subtasks, done: false });
  if (!save()) return;
  closeModal();
  toast('Задача добавлена');
}
function removeTask(i) {
  const task = data.tasks[i];
  if (!task || !confirm(`Удалить задачу «${taskText(task)}»?`)) return;
  removeRecord('tasks', i, 'Задача удалена');
}
function setTaskDone(task, done) {
  task.done = done;
  task.completedAt = done ? new Date().toISOString() : '';
}
function doneTask(i) {
  const task = ensureTask(i),
    next = !task.done;
  if (task.subtasks.length)
    task.subtasks = task.subtasks.map((subtask) => ({ text: subtaskText(subtask), done: next }));
  setTaskDone(task, next);
  if (!save()) return;
  toast(next ? 'Задача выполнена' : 'Задача снова активна');
}
function toggleSubtask(i, j) {
  const task = ensureTask(i),
    subtask = task.subtasks[j];
  task.subtasks[j] = { text: subtaskText(subtask), done: !subtaskDone(subtask) };
  const complete = task.subtasks.length > 0 && task.subtasks.every(subtaskDone);
  setTaskDone(task, complete);
  if (!save()) return;
  if (task.done) toast('Все подзадачи выполнены');
}
function addSubtask(i) {
  ensureTask(i);
  modalContent.innerHTML = `<h3>Новая подзадача</h3><div class="field"><label for="newSubtaskName">Название</label><input id="newSubtaskName" placeholder="Например, прочитать параграф"></div><div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveSubtask(${i})">Добавить</button></div>`;
  openSheet();
}
function saveSubtask(i) {
  const name = document.getElementById('newSubtaskName').value.trim();
  if (!name) {
    toast('Укажи название подзадачи');
    return;
  }
  const task = ensureTask(i);
  task.subtasks.push({ text: name, done: false });
  setTaskDone(task, false);
  if (!save()) return;
  closeModal();
  toast('Подзадача добавлена');
}
function editTask(i) {
  const task = ensureTask(i);
  modalContent.innerHTML = `<h3>Изменить задачу</h3><div class="field"><label for="editTaskName">Название</label><input id="editTaskName" value="${esc(task.text)}"></div><div class="field"><label for="editTaskDate">Когда выполнить</label><input id="editTaskDate" type="date" value="${esc(task.dueDate || '')}"></div><div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveTaskEdit(${i})">Сохранить</button></div>`;
  openSheet();
}
function saveTaskEdit(i) {
  const task = ensureTask(i),
    name = document.getElementById('editTaskName').value.trim(),
    dueDate = document.getElementById('editTaskDate').value;
  if (!name) {
    toast('Укажи название задачи');
    return;
  }
  task.text = name;
  task.dueDate = dueDate;
  if (!save()) return;
  closeModal();
  toast('Задача обновлена');
}
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  calendarSelected = localDateKey(new Date());
function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function openCalendar() {
  calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  calendarSelected = localDateKey(new Date());
  modalContent.classList.add('calendar-modal');
  openSheet();
  renderCalendar();
}
function calendarTaskState(dateKey) {
  const tasks = data.tasks.filter((task) => typeof task !== 'string' && task.dueDate === dateKey);
  if (!tasks.length) return '';
  const allDone = tasks.every(taskDone);
  return allDone ? 'finished' : 'missed';
}
function renderCalendar() {
  const year = calendarMonth.getFullYear(),
    month = calendarMonth.getMonth(),
    first = new Date(year, month, 1),
    days = new Date(year, month + 1, 0).getDate(),
    offset = (first.getDay() + 6) % 7,
    today = localDateKey(new Date()),
    monthLabel = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(first);
  const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => `<span>${day}</span>`).join(''),
    empty = Array.from({ length: offset }, () => '<span class="calendar-empty"></span>').join('');
  const cells = Array.from({ length: days }, (_, index) => {
    const day = index + 1,
      key = localDateKey(new Date(year, month, day)),
      past = key < today,
      planned = data.tasks.some((task) => typeof task !== 'string' && task.dueDate === key),
      state = past ? calendarTaskState(key) : planned ? 'planned' : '',
      classes = [
        'calendar-day',
        past ? 'past' : '',
        state,
        key === today ? 'today' : '',
        key === calendarSelected ? 'selected' : '',
      ]
        .filter(Boolean)
        .join(' ');
    return `<button class="${classes}" aria-label="${day} ${monthLabel}${planned ? '. Есть задача' : ''}${state === 'finished' ? '. Все задачи выполнены' : state === 'missed' ? '. Есть невыполненные задачи' : ''}" onclick="selectCalendarDay('${key}')">${day}${planned ? '<span class="calendar-dot"></span>' : ''}</button>`;
  }).join('');
  const selectedDate = new Date(`${calendarSelected}T00:00:00`),
    selectedLabel = new Intl.DateTimeFormat('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(selectedDate);
  modalContent.innerHTML = `<div class="calendar-heading"><h3>Календарь</h3><div class="calendar-nav"><button aria-label="Предыдущий месяц" onclick="changeCalendarMonth(-1)">‹</button><button aria-label="Следующий месяц" onclick="changeCalendarMonth(1)">›</button></div></div><div class="calendar-month-label">${monthLabel}</div><div class="calendar-weekdays">${weekdays}</div><div class="calendar-grid">${empty}${cells}</div><div class="calendar-legend"><span><i class="legend-dot"></i>Без событий</span><span><i class="legend-dot purple"></i>Запланировано</span><span><i class="legend-dot green"></i>Выполнено</span><span><i class="legend-dot red"></i>Не выполнено</span></div><div class="calendar-detail" id="calendarDetail">${calendarDayDetails(calendarSelected, selectedLabel)}</div><button class="calendar-close" onclick="closeModal()">Закрыть</button>`;
}
function changeCalendarMonth(amount) {
  calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + amount, 1);
  calendarSelected = localDateKey(calendarMonth);
  renderCalendar();
}
function selectCalendarDay(dateKey) {
  calendarSelected = dateKey;
  renderCalendar();
}
function calendarDayDetails(dateKey, label) {
  const scheduled = data.tasks.filter((task) => typeof task !== 'string' && task.dueDate === dateKey),
    operations = data.operations.filter(
      (operation) => operation.date && localDateKey(new Date(operation.date)) === dateKey,
    );
  let html = `<h4>${label}</h4><button class="add-btn" onclick="addTask(\'${dateKey}\')">＋ Задача на этот день</button>`;
  if (!scheduled.length && !operations.length)
    return html + '<div class="empty-state">На этот день ничего не запланировано и операций нет.</div>';
  if (scheduled.length) {
    html += '<div class="calendar-item-meta">Задачи</div>';
    html += scheduled
      .map((task) => {
        const done = taskDone(task),
          subs = taskSubtasks(task),
          subRows = subs
            .map(
              (subtask) =>
                `<div class="calendar-item-meta">${subtaskDone(subtask) ? '✓' : '○'} ${esc(subtaskText(subtask))} · ${subtaskDone(subtask) ? 'выполнено' : dateKey < localDateKey(new Date()) ? 'не выполнено' : 'запланировано'}</div>`,
            )
            .join('');
        return `<div class="calendar-item ${done ? 'done' : 'missed'}"><div class="calendar-item-title">${done ? '✓' : '○'} ${esc(taskText(task))}</div><div class="calendar-item-meta">${done ? 'Выполнено' : dateKey < localDateKey(new Date()) ? 'Не выполнено' : 'Запланировано'}</div>${subRows}</div>`;
      })
      .join('');
  }
  if (operations.length) {
    html += '<div class="calendar-item-meta" style="margin-top:10px">Операции</div>';
    html += operations
      .map(
        (operation) =>
          `<div class="calendar-item"><div class="calendar-item-title">${esc(operation.icon || '')} ${esc(operation.name || 'Операция')}</div><div class="calendar-item-meta">${operation.category ? `${esc(operation.category)} · ` : ''}<span class="${operation.type === 'minus' ? 'minus' : 'plus'}">${operation.type === 'minus' ? 'Расход −' : 'Доход +'}${fmt(operation.amount)} ₽</span></div></div>`,
      )
      .join('');
  }
  return html;
}
function renderInsights() {
  const income = data.operations
    .filter((op) => op.type === 'plus')
    .reduce((sum, op) => sum + (Number(op.amount) || 0), 0);
  const expense = data.operations
    .filter((op) => op.type === 'minus')
    .reduce((sum, op) => sum + (Number(op.amount) || 0), 0);
  insightBalance.textContent = `${fmt(income - expense)} ₽`;
  insightIncome.textContent = `+${fmt(income)} ₽`;
  insightExpense.textContent = `−${fmt(expense)} ₽`;
  insightSummary.innerHTML = `<div><span>Операций</span><b>${data.operations.length}</b></div><div><span>Целей</span><b>${data.goals.length}</b></div><div><span>Накоплено на цели</span><b>${fmt(data.goals.reduce((sum, g) => sum + (Number(g.saved) || 0), 0))} ₽</b></div>`;
  insightOperations.innerHTML =
    data.operations.slice(0, 10).map(operationCard).join('') ||
    '<div class="empty-state">Операций пока нет. Добавьте доход или расход в разделе «Финансы».</div>';
}
function renderNotes() {
  notesList.innerHTML =
    data.notes
      .map((note, i) =>
        matchesSearch(noteSearch, note.title, note.body)
          ? `<article class="card note-card"><div class="note-heading"><h2>${esc(note.title)}</h2><div class="note-actions"><button class="action edit" aria-label="Редактировать заметку" onclick="openNote(${i})">✎</button><button class="action delete" aria-label="Удалить заметку" onclick="deleteNote(${i})">×</button></div></div><p>${esc(note.body).replace(/\n/g, '<br>')}</p></article>`
          : '',
      )
      .join('') ||
    (noteSearch.value
      ? '<div class="card empty-state">Ничего не найдено</div>'
      : '<div class="card empty-state">Заметок пока нет. Запишите первую идею или план.</div>');
}
function openNote(index = -1) {
  const note = data.notes[index] || { title: '', body: '' };
  modalContent.innerHTML = `<h3>${index < 0 ? 'Новая заметка' : 'Редактировать заметку'}</h3><div class="field"><label for="noteTitle">Заголовок</label><input id="noteTitle" maxlength="100" value="${esc(note.title)}" placeholder="Например, идея для видео"></div><div class="field"><label for="noteBody">Текст</label><textarea id="noteBody" rows="6" placeholder="Напишите что-нибудь…">${esc(note.body)}</textarea></div><div class="modal-actions"><button class="cancel" onclick="closeModal()">Отмена</button><button class="save" onclick="saveNote(${index})">Сохранить</button></div>`;
  openSheet();
}
function saveNote(index) {
  const title = noteTitle.value.trim(),
    body = noteBody.value.trim();
  if (!title) {
    toast('Введите заголовок заметки');
    return;
  }
  noteSearch.value = '';
  const note = { title, body };
  if (index < 0) data.notes.unshift(note);
  else data.notes[index] = note;
  if (!save()) return;
  closeModal();
  toast('Заметка сохранена');
}
function deleteNote(index) {
  if (!confirm('Удалить заметку?')) return;
  removeRecord('notes', index, 'Заметка удалена');
}
function removeRecord(collection, index, message) {
  const [record] = data[collection].splice(index, 1);
  if (!save()) return;
  toast(message, () => {
    data[collection].splice(index, 0, record);
    if (save()) toast('Запись восстановлена');
  });
}

function toast(message, undo) {
  const box = document.getElementById('toast');
  box.textContent = message;
  if (undo) {
    const button = document.createElement('button');
    button.textContent = 'Отменить';
    button.onclick = undo;
    box.append(button);
  }
  box.classList.add('show');
  clearTimeout(window.tt);
  window.tt = setTimeout(
    () => {
      box.classList.remove('show');
      box.textContent = '';
    },
    undo ? 6500 : 2400,
  );
}
// Start application
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modal.classList.contains('show')) closeModal();
});
applyProfile();
render();
show('home');
initNavDrag();
window.addEventListener('resize', moveNavDrop);
if ('ResizeObserver' in window) new ResizeObserver(moveNavDrop).observe(document.querySelector('.bottom'));
todayDate.textContent = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
}).format(new Date());
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
