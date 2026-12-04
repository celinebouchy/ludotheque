const STORAGE_KEY = 'checkpoint-games-v1';

const elements = {
  list: document.querySelector('#game-list'),
  empty: document.querySelector('#empty-state'),
  dialog: document.querySelector('#game-dialog'),
  form: document.querySelector('#game-form'),
  search: document.querySelector('#search-input'),
  filterRow: document.querySelector('#filter-row'),
  toast: document.querySelector('#toast'),
};

let games = loadGames();
let activeView = 'backlog';
let activeFilter = 'all';
let toastTimeout;

function loadGames() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((game) => game && typeof game.id === 'string' && typeof game.name === 'string') : [];
  } catch (error) {
    console.error('Impossible de lire la collection sauvegardée.', error);
    return [];
  }
}

function saveGames() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(games));
  } catch (error) {
    console.error('Impossible de sauvegarder la collection.', error);
    showToast('Sauvegarde impossible sur cet appareil.');
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function formatDate(dateString) {
  if (!dateString) return '';
  const date = new Date(`${dateString}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function isUpcoming(dateString) {
  if (!dateString) return false;
  const date = new Date(`${dateString}T23:59:59`);
  return date >= new Date();
}

function getVisibleGames() {
  const query = elements.search.value.trim().toLocaleLowerCase('fr');
  return games
    .filter((game) => game.listType === activeView)
    .filter((game) => activeView !== 'backlog' || activeFilter === 'all' || game.status === activeFilter)
    .filter((game) => !query || `${game.name} ${game.platform || ''}`.toLocaleLowerCase('fr').includes(query))
    .sort((a, b) => {
      if (activeView === 'wishlist') {
        const aDate = a.releaseDate || '9999-12-31';
        const bDate = b.releaseDate || '9999-12-31';
        return aDate.localeCompare(bDate) || a.name.localeCompare(b.name, 'fr');
      }
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}

function renderGame(game) {
  const initial = escapeHtml(game.name.trim().charAt(0).toLocaleUpperCase('fr'));
  const platform = game.platform ? `<span>${escapeHtml(game.platform)}</span>` : '';
  const notes = game.notes ? `<span class="meta-separator">·</span><span>${escapeHtml(game.notes)}</span>` : '';
  const statusClass = {
    'En cours': 'status-playing',
    'Terminé': 'status-finished',
    'Abandonné': 'status-dropped',
  }[game.status] || '';
  const release = game.releaseDate
    ? `<div class="game-date ${isUpcoming(game.releaseDate) ? 'upcoming' : ''}">${activeView === 'wishlist' && isUpcoming(game.releaseDate) ? 'Sortie · ' : ''}${escapeHtml(formatDate(game.releaseDate))}</div>`
    : '';
  const status = activeView === 'backlog'
    ? `<span class="status-pill ${statusClass}">${escapeHtml(game.status || 'À commencer')}</span>`
    : '';
  return `
    <article class="game-card">
      <div class="game-art" aria-hidden="true">${initial}</div>
      <div class="game-main">
        <h3 class="game-name">${escapeHtml(game.name)}</h3>
        <div class="game-meta">${platform}${platform && notes ? '<span class="meta-separator">·</span>' : ''}${notes}</div>
      </div>
      <div class="game-trailing">
        <div class="game-info">${release}${status}</div>
        <button class="edit-button" data-edit="${escapeHtml(game.id)}" aria-label="Modifier ${escapeHtml(game.name)}">✎</button>
      </div>
    </article>`;
}

function render() {
  const visibleGames = getVisibleGames();
  const backlog = games.filter((game) => game.listType === 'backlog');
  const wishlist = games.filter((game) => game.listType === 'wishlist');
  document.querySelector('#collection-count').textContent = backlog.length;
  document.querySelector('#wishlist-count').textContent = wishlist.length;
  document.querySelector('#stat-backlog').textContent = backlog.length;
  document.querySelector('#stat-playing').textContent = backlog.filter((game) => game.status === 'En cours').length;
  document.querySelector('#stat-upcoming').textContent = wishlist.filter((game) => isUpcoming(game.releaseDate)).length;
  document.querySelector('#list-count').textContent = visibleGames.length;

  const isWishlist = activeView === 'wishlist';
  document.querySelector('#breadcrumb-current').textContent = isWishlist ? 'WISHLIST' : 'COLLECTION';
  document.querySelector('#page-eyebrow').textContent = isWishlist ? 'LES PROCHAINES PÉPITES' : 'TON PROCHAIN GRAND VOYAGE';
  document.querySelector('#page-title').innerHTML = `${isWishlist ? 'Ma wishlist' : 'Ma collection'}<span class="title-dot">.</span>`;
  document.querySelector('#page-description').textContent = isWishlist
    ? 'Les jeux qui te font envie, et leur prochaine date de sortie.'
    : 'Tous tes jeux, et celui auquel tu joueras ensuite.';
  document.querySelector('#list-title').innerHTML = `${isWishlist ? 'Les jeux qui te tentent' : 'Ton backlog'} <span class="heading-count" id="list-count">${visibleGames.length}</span>`;
  document.querySelector('#list-subtitle').textContent = isWishlist
    ? 'Les dates de sortie connues apparaissent en premier.'
    : 'La prochaine aventure est peut-être ici.';
  elements.filterRow.classList.toggle('hidden', isWishlist);

  elements.list.innerHTML = visibleGames.map(renderGame).join('');
  elements.empty.classList.toggle('hidden', visibleGames.length > 0);
  elements.list.classList.toggle('hidden', visibleGames.length === 0);

  if (games.filter((game) => game.listType === activeView).length > 0 && visibleGames.length === 0) {
    document.querySelector('#empty-title').textContent = 'Aucun résultat trouvé';
    document.querySelector('#empty-copy').textContent = 'Essaie un autre nom ou change le filtre pour retrouver ton jeu.';
    document.querySelector('#empty-add-button').classList.add('hidden');
  } else {
    document.querySelector('#empty-title').textContent = isWishlist ? 'La prochaine pépite ?' : 'Ton aventure commence ici';
    document.querySelector('#empty-copy').textContent = isWishlist
      ? 'Ajoute les jeux qui te font envie et garde un œil sur leur date de sortie.'
      : 'Ajoute les jeux que tu veux découvrir et compose ton backlog à ton rythme.';
    document.querySelector('#empty-add-button').classList.remove('hidden');
  }
}

function openDialog(game = null) {
  elements.form.reset();
  document.querySelector('#game-id').value = game ? game.id : '';
  document.querySelector('#dialog-title').textContent = game ? 'Modifier le jeu' : 'Ajouter un jeu';
  document.querySelector('#game-name').value = game ? game.name : '';
  document.querySelector('#game-platform').value = game ? game.platform : '';
  document.querySelector('#game-list-type').value = game ? game.listType : activeView;
  document.querySelector('#game-status').value = game ? game.status : 'À commencer';
  document.querySelector('#game-release').value = game ? game.releaseDate : '';
  document.querySelector('#game-notes').value = game ? game.notes : '';
  document.querySelector('#delete-game-button').classList.toggle('hidden', !game);
  elements.dialog.showModal();
  document.querySelector('#game-name').focus();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => elements.toast.classList.remove('visible'), 2600);
}

document.querySelectorAll('.nav-link').forEach((button) => {
  button.addEventListener('click', () => {
    activeView = button.dataset.view;
    activeFilter = 'all';
    elements.search.value = '';
    document.querySelectorAll('.nav-link').forEach((link) => {
      const selected = link === button;
      link.classList.toggle('active', selected);
      if (selected) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    document.querySelectorAll('.filter-chip').forEach((chip) => chip.classList.toggle('selected', chip.dataset.filter === 'all'));
    render();
  });
});

elements.filterRow.addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (!button) return;
  activeFilter = button.dataset.filter;
  document.querySelectorAll('.filter-chip').forEach((chip) => chip.classList.toggle('selected', chip === button));
  render();
});

elements.search.addEventListener('input', render);
document.querySelector('#add-game-button').addEventListener('click', () => openDialog());
document.querySelector('#empty-add-button').addEventListener('click', () => openDialog());
document.querySelector('#close-dialog').addEventListener('click', () => elements.dialog.close());
document.querySelector('#cancel-dialog').addEventListener('click', () => elements.dialog.close());
elements.dialog.addEventListener('click', (event) => {
  if (event.target === elements.dialog) elements.dialog.close();
});

elements.list.addEventListener('click', (event) => {
  const button = event.target.closest('[data-edit]');
  if (!button) return;
  const game = games.find((item) => item.id === button.dataset.edit);
  if (game) openDialog(game);
});

elements.form.addEventListener('submit', (event) => {
  event.preventDefault();
  const id = document.querySelector('#game-id').value;
  const previous = games.find((game) => game.id === id);
  const game = {
    id: id || (window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`),
    name: document.querySelector('#game-name').value.trim(),
    platform: document.querySelector('#game-platform').value,
    listType: document.querySelector('#game-list-type').value,
    status: document.querySelector('#game-status').value,
    releaseDate: document.querySelector('#game-release').value,
    notes: document.querySelector('#game-notes').value.trim(),
    updatedAt: new Date().toISOString(),
    createdAt: previous ? previous.createdAt : new Date().toISOString(),
  };
  if (!game.name) return;
  games = previous ? games.map((item) => item.id === id ? game : item) : [...games, game];
  saveGames();
  elements.dialog.close();
  render();
  showToast(previous ? 'Jeu mis à jour.' : 'Jeu ajouté à ta collection.');
});

document.querySelector('#delete-game-button').addEventListener('click', () => {
  const id = document.querySelector('#game-id').value;
  const game = games.find((item) => item.id === id);
  if (!game || !window.confirm(`Supprimer « ${game.name} » de ta liste ?`)) return;
  games = games.filter((item) => item.id !== id);
  saveGames();
  elements.dialog.close();
  render();
  showToast('Jeu supprimé.');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch((error) => {
      console.error('Impossible de démarrer le mode hors connexion.', error);
    });
  });
}

render();
