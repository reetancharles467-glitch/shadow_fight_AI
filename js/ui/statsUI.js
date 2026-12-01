/**
 * @fileoverview Statistics screen controller with lazy-loaded Chart.js analytics visualizations.
 */

import { ensureChartLibrary } from '../core/resourceLoader.js';

export class StatsUI {
  constructor() {
    this.perfChart = null;
    this.actionChart = null;
  }

  async render(stats, sessionStats) {
    this._renderKpis(stats, sessionStats);

    try {
      const Chart = await ensureChartLibrary();
      this._renderCharts(Chart, stats);
    } catch {
      // If offline and CDN Chart.js cannot load, KPIs still display cleanly
    }
  }

  _renderKpis(stats, session) {
    const totalMatches = stats.wins + stats.losses;
    const winRate = totalMatches > 0 ? Math.round((stats.wins / totalMatches) * 100) : 0;
    const avgAcc =
      stats.totalPunchesThrown > 0
        ? Math.round((stats.totalPunchesLanded / stats.totalPunchesThrown) * 100)
        : 0;

    document.getElementById('stat-wl').textContent = `${stats.wins} / ${stats.losses}`;
    document.getElementById('stat-winrate').textContent = `${winRate}% Win Rate`;
    document.getElementById('stat-best-score').textContent = stats.bestScore.toLocaleString();
    document.getElementById('stat-total-matches').textContent = `${totalMatches} Matches Total`;
    document.getElementById('stat-best-combo').textContent = `${stats.bestCombo}x`;
    document.getElementById('stat-total-combos').textContent = `${stats.totalCombos} Combos Landed`;
    document.getElementById('stat-avg-accuracy').textContent = `${avgAcc}%`;
    document.getElementById('stat-best-reaction').textContent = stats.bestReactionMs
      ? `Best Reaction: ${stats.bestReactionMs} ms`
      : 'Best Reaction: -- ms';

    // Session metrics
    document.getElementById('sess-matches').textContent = String(session.matches);
    document.getElementById('sess-wins').textContent = String(session.wins);
    document.getElementById('sess-combo').textContent = `${session.bestCombo}x`;

    const sessAvgReact =
      session.reactionTimes.length > 0
        ? `${Math.round(session.reactionTimes.reduce((a, b) => a + b, 0) / session.reactionTimes.length)} ms`
        : '-- ms';
    document.getElementById('sess-reaction').textContent = sessAvgReact;
  }

  _renderCharts(Chart, stats) {
    const perfCanvas = document.getElementById('chart-performance');
    const actCanvas = document.getElementById('chart-actions');
    if (!perfCanvas || !actCanvas) return;

    if (this.perfChart) this.perfChart.destroy();
    if (this.actionChart) this.actionChart.destroy();

    const history = stats.matchHistory.slice(-12);
    const labels = history.length > 0 ? history.map((_, i) => `Match ${i + 1}`) : ['No Matches Yet'];
    const accData = history.length > 0 ? history.map((m) => m.accuracy) : [0];
    const reactData = history.length > 0 ? history.map((m) => m.avgReactionMs || 0) : [0];

    this.perfChart = new Chart(perfCanvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Accuracy (%)',
            data: accData,
            borderColor: '#00f0ff',
            backgroundColor: 'rgba(0, 240, 255, 0.14)',
            tension: 0.35,
            fill: true,
            yAxisID: 'y'
          },
          {
            label: 'Reaction Time (ms)',
            data: reactData,
            borderColor: '#b429ff',
            backgroundColor: 'rgba(180, 41, 255, 0.12)',
            tension: 0.35,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: '#eef6ff' } }
        },
        scales: {
          x: { ticks: { color: '#98adc8' }, grid: { color: 'rgba(255,255,255,0.06)' } },
          y: {
            position: 'left',
            min: 0,
            max: 100,
            ticks: { color: '#00f0ff' },
            grid: { color: 'rgba(255,255,255,0.06)' }
          },
          y1: {
            position: 'right',
            min: 0,
            ticks: { color: '#b429ff' },
            grid: { drawOnChartArea: false }
          }
        }
      }
    });

    const ac = stats.actionCounts;
    this.actionChart = new Chart(actCanvas, {
      type: 'bar',
      data: {
        labels: ['Attacks', 'Blocks', 'Dodges', 'Charges', 'Specials', 'Ultimates'],
        datasets: [
          {
            label: 'Total Executed',
            data: [ac.attacks, ac.blocks, ac.dodges, ac.charges, ac.specials, ac.ultimates || 0],
            backgroundColor: [
              'rgba(0, 240, 255, 0.72)',
              'rgba(41, 121, 255, 0.72)',
              'rgba(180, 41, 255, 0.72)',
              'rgba(0, 255, 157, 0.72)',
              'rgba(255, 190, 11, 0.75)',
              'rgba(255, 42, 85, 0.82)'
            ],
            borderColor: ['#00f0ff', '#2979ff', '#b429ff', '#00ff9d', '#ffbe0b', '#ff2a55'],
            borderWidth: 1.5,
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: { ticks: { color: '#eef6ff' }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { color: '#98adc8' }, grid: { color: 'rgba(255,255,255,0.06)' } }
        }
      }
    });
  }
}
