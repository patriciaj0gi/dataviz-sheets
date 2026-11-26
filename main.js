
import Chart from 'chart.js/auto';

let sheets = [], charts = {};

const colors = [
    '#2563eb', '#dc2626', '#16a34a', '#9333ea',
    '#ea580c', '#0891b2', '#db2777', '#ca8a04',
    '#4f46e5', '#65a30d', '#e11d48', '#0d9488'
];

async function init() {
    const res = await fetch('/api/data');
    sheets = await res.json();

    if (!res.ok) throw new Error(sheets.error || 'Could not load data');
    if (!sheets.length) throw new Error('No participant data found');

    const select = document.querySelector('#studentSelect');

    sheets.forEach((s, i) => select.add(new Option(s.name, i)));
    select.addEventListener('change', () => updateStudent(sheets[select.value]));

    updateClassStats();
    drawClassComparison();
    renderLeaderboard();
    updateStudent(sheets[0]);
}

function readings(sheet, metric) {
    return (sheet[metric] ?? []).filter(p => p.date).map(p => {
        const v = p.value === null || p.value === '' ? null : Number(String(p.value).replace(/,/g, ''));
        return { date: p.date, value: Number.isFinite(v) ? v : null };
    });
}

function sum(points) {
    return points.reduce((total, p) => total + (typeof p === 'number' ? p : p.value ?? 0), 0);
}

function average(points) {
    const values = points.map(p => typeof p === 'number' ? p : p.value).filter(v => v !== null && v !== undefined);
    return values.length ? sum(values) / values.length : 0;
}

function updateStudent(sheet) {
    const steps = readings(sheet, 'steps_count');
    const screen = readings(sheet, 'screen_total_min').map(p => ({ ...p, value: p.value === null ? null : p.value / 60 }));
    const absences = readings(sheet, 'school_absences_count');

    drawChart('steps', 'Steps', steps, sheet.name);
    drawChart('screenTime', 'Hours', screen, sheet.name);
    drawChart('absences', 'Absences', absences, sheet.name);
    updateStudentStats(steps, screen, absences);
    renderApps(sheet);
}

function drawChart(id, unit, data, name) {
    charts[id]?.destroy();

    charts[id] = new Chart(document.getElementById(id), {
        type: 'line',
        data: {
            datasets: [{
                label: name,
                data,
                backgroundColor: 'rgba(96, 165, 250, 0.15)',
                borderColor: '#2563eb',
                borderWidth: 3,
                pointBackgroundColor: '#2563eb',
                pointRadius: 4,
                pointHoverRadius: 7,
                tension: 0.35,
                fill: true
            }]
        },
        options: {
            responsive: true,
            parsing: { xAxisKey: 'date', yAxisKey: 'value' },
            scales: {
                y: {
                    beginAtZero: true,
                    title: { display: true, text: unit }
                }
            }
        }
    });
}

function updateStudentStats(steps, screen, absences) {
    document.querySelector('#totalSteps').textContent = sum(steps).toLocaleString();
    document.querySelector('#averageScreenTime').textContent = average(screen).toFixed(1) + ' hours';
    document.querySelector('#totalAbsences').textContent = sum(absences).toLocaleString();
}

function renderApps(sheet) {
    const apps = new Map();

    for (let i = 1; i <= 3; i++) {
        const names = sheet[`screen_app${i}_name`] ?? [];
        const times = sheet[`screen_app${i}_min`] ?? [];

        names.forEach(p => {
            const name = String(p.value ?? '').trim();
            const time = times.find(t => t.date === p.date)?.value;

            if (!name || time === null || time === undefined || time === '') return;

            const minutes = Number(String(time).replace(/,/g, ''));
            if (Number.isFinite(minutes)) apps.set(name, (apps.get(name) ?? 0) + minutes);
        });
    }

    const container = document.querySelector('#appsContainer');
    container.replaceChildren();

    [...apps].sort((a, b) => b[1] - a[1]).forEach(([name, minutes]) => {
        const card = document.createElement('div');
        card.className = 'app-card';

        const title = document.createElement('h2');
        title.textContent = name;

        const time = document.createElement('p');
        time.textContent = `${(minutes / 60).toFixed(1)} hours`;

        card.append(title, time);
        container.append(card);
    });
}

function updateClassStats() {
    const steps = sheets.map(s => average(readings(s, 'steps_count')));
    const screen = sheets.map(s => average(readings(s, 'screen_total_min').map(p => ({
        value: p.value === null ? null : p.value / 60
    }))));
    const absences = sheets.reduce((total, s) => total + sum(readings(s, 'school_absences_count')), 0);

    document.querySelector('#classSteps').textContent = Math.round(average(steps)).toLocaleString();
    document.querySelector('#classScreenTime').textContent = average(screen).toFixed(1) + ' hours';
    document.querySelector('#classAbsences').textContent = absences.toLocaleString();
}

function drawClassComparison() {
    charts.classSteps?.destroy();

    charts.classSteps = new Chart(document.querySelector('#classStepsChart'), {
        type: 'line',
        data: {
            datasets: sheets.map((s, i) => ({
                label: s.name,
                data: readings(s, 'steps_count'),
                borderColor: colors[i % colors.length],
                backgroundColor: 'transparent',
                borderWidth: 2,
                pointRadius: 0,
                pointHoverRadius: 5,
                tension: 0.3,
                spanGaps: false
            }))
        },
        options: {
            responsive: true,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: {
                        usePointStyle: true,
                        pointStyle: 'circle',
                        boxWidth: 8,
                        padding: 15,
                        font: {
                            size: 11
                        }
                    }
                }
            },
            parsing: {
                xAxisKey: 'date',
                yAxisKey: 'value'
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Steps'
                    }
                },
                x: {
                    title: {
                        display: true,
                        text: 'Date'
                    }
                }
            }
        }
    });
}

function renderLeaderboard() {
    const leaderboard = sheets.map(sheet => ({
        name: sheet.name,
        steps: sum(readings(sheet, 'steps_count'))
    })).sort((a, b) => b.steps - a.steps);

    const container = document.querySelector('#leaderboard');
    container.replaceChildren();

    leaderboard.forEach((student, index) => {
        const item = document.createElement('div');
        item.className = 'leaderboard-item';

        const rank = document.createElement('span');
        rank.className = 'leaderboard-rank';
        rank.textContent = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;

        const name = document.createElement('span');
        name.className = 'leaderboard-name';
        name.textContent = student.name;

        const steps = document.createElement('span');
        steps.className = 'leaderboard-steps';
        steps.textContent = student.steps.toLocaleString();

        item.append(rank, name, steps);
        container.append(item);
    });
}

init().catch(error => {
    document.querySelector('#error').textContent = error.message;
    console.error(error);
});
