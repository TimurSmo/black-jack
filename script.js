const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const RED_SUITS = new Set(['♥','♦']);

let deck = [];
let playerHand = [];
let dealerHand = [];
let balance = 1000;
let currentBet = 0;
let lastWin = null;
let gamePhase = 'betting';
let dealDelay = 0;

const $ = id => document.getElementById(id);

function buildDeck() {
  deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ suit, rank });
    }
  }
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cardValue(rank) {
  if (rank === 'A') return 11;
  if (['J','Q','K'].includes(rank)) return 10;
  return parseInt(rank);
}

function calcScore(hand) {
  let total = 0;
  let aces = 0;
  for (const card of hand) {
    if (card.hidden) continue;
    total += cardValue(card.rank);
    if (card.rank === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return total;
}

function isBlackjack(hand) {
  return hand.length === 2 && calcScore(hand) === 21;
}

function drawCard(hidden = false) {
  if (deck.length < 10) {
    buildDeck();
    shuffle(deck);
  }
  const card = deck.pop();
  card.hidden = hidden;
  return card;
}

function renderCard(card, delay = 0) {
  const el = document.createElement('div');
  el.className = 'card';
  el.style.animationDelay = delay + 'ms';

  if (card.hidden) {
    el.classList.add('hidden');
    return el;
  }

  const isRed = RED_SUITS.has(card.suit);
  el.classList.add(isRed ? 'red' : 'black');

  el.innerHTML = `
    <div class="corner-top">
      <div class="rank">${card.rank}</div>
      <div class="suit">${card.suit}</div>
    </div>
    <div class="center-suit">${card.suit}</div>
    <div class="corner-bot">
      <div class="rank">${card.rank}</div>
      <div class="suit">${card.suit}</div>
    </div>
  `;
  return el;
}

function renderHand(handEl, hand, startDelay = 0) {
  handEl.innerHTML = '';
  hand.forEach((card, i) => {
    const el = renderCard(card, startDelay + i * 120);
    handEl.appendChild(el);
  });
}

function updateScores(revealAll = false) {
  const pScore = calcScore(playerHand);
  const dScore = revealAll ? calcScore(dealerHand) : calcScore(dealerHand.filter(c => !c.hidden));

  $('player-score').textContent = pScore;
  $('dealer-score').textContent = revealAll ? dScore : (dealerHand.find(c => !c.hidden) ? calcScore([dealerHand.find(c => !c.hidden)]) : '—');

  $('player-score').classList.toggle('bust', pScore > 21);
  $('player-score').classList.toggle('bj', isBlackjack(playerHand));
  $('dealer-score').classList.toggle('bust', revealAll && dScore > 21);
}

function setStatus(msg, type = '') {
  const b = $('status-banner');
  b.className = 'status-banner' + (type ? ' ' + type : '');
  $('status-text').textContent = msg;
}

function updateBankUI() {
  $('balance').textContent = balance;
  $('current-bet').textContent = currentBet;
  $('last-win').textContent = lastWin === null ? '—' : (lastWin >= 0 ? '+' + lastWin : lastWin);
}

function setGameControls(phase) {
  const betting  = phase === 'betting';
  const playing  = phase === 'playing';
  const canDouble = playing && playerHand.length === 2 && balance >= currentBet;

  $('btn-deal').disabled   = !betting || currentBet === 0;
  $('btn-hit').disabled    = !playing;
  $('btn-stand').disabled  = !playing;
  $('btn-double').disabled = !canDouble;

  document.querySelectorAll('.chip').forEach(c => {
    c.disabled = !betting;
  });
}

function highlightCards(handEl, win) {
  handEl.querySelectorAll('.card:not(.hidden)').forEach(c => {
    if (win) c.classList.add('win-highlight');
  });
}

function revealDealerCard() {
  const hidden = dealerHand.find(c => c.hidden);
  if (hidden) hidden.hidden = false;
  renderHand($('dealer-hand'), dealerHand);
  updateScores(true);
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function dealerTurn() {
  revealDealerCard();
  await sleep(500);

  while (calcScore(dealerHand) < 17) {
    dealerHand.push(drawCard());
    renderHand($('dealer-hand'), dealerHand);
    updateScores(true);
    await sleep(450);
  }

  const pScore = calcScore(playerHand);
  const dScore = calcScore(dealerHand);
  const dBust  = dScore > 21;
  const pBj    = isBlackjack(playerHand);
  const dBj    = isBlackjack(dealerHand);

  let resultType, resultMsg, payout;

  if (pBj && dBj) {
    resultType = 'push'; resultMsg = 'Push — Both Blackjack!'; payout = currentBet;
  } else if (pBj) {
    resultType = 'bj'; resultMsg = '♦ BLACKJACK! ♦'; payout = Math.floor(currentBet * 2.5);
  } else if (dBj) {
    resultType = 'lose'; resultMsg = 'Dealer Blackjack — You lose'; payout = 0;
  } else if (dBust) {
    resultType = 'win'; resultMsg = 'Dealer Busts — You Win!'; payout = currentBet * 2;
  } else if (pScore > dScore) {
    resultType = 'win'; resultMsg = 'You Win!'; payout = currentBet * 2;
  } else if (pScore < dScore) {
    resultType = 'lose'; resultMsg = 'Dealer Wins'; payout = 0;
  } else {
    resultType = 'push'; resultMsg = 'Push — Tie!'; payout = currentBet;
  }

  const net = payout - currentBet;
  balance += payout;
  lastWin = net;
  currentBet = 0;
  gamePhase = 'betting';
  updateBankUI();
  setStatus(resultMsg, resultType);
  setGameControls('betting');

  if (resultType === 'win' || resultType === 'bj') {
    highlightCards($('player-hand'), true);
  } else if (resultType === 'lose') {
    highlightCards($('dealer-hand'), true);
  }

  updateScores(true);
}

async function deal() {
  if (currentBet === 0 || gamePhase !== 'betting') return;
  if (balance < currentBet) return;

  balance -= currentBet;
  updateBankUI();

  buildDeck();
  shuffle(deck);
  playerHand = [];
  dealerHand = [];

  $('player-hand').innerHTML = '';
  $('dealer-hand').innerHTML = '';
  $('player-score').className = 'score-badge player-badge';
  $('dealer-score').className = 'score-badge';

  gamePhase = 'playing';
  setGameControls('playing');
  setStatus('Your turn — Hit or Stand', '');

  playerHand.push(drawCard());
  renderHand($('player-hand'), playerHand);
  await sleep(160);

  dealerHand.push(drawCard());
  renderHand($('dealer-hand'), dealerHand);
  await sleep(160);

  playerHand.push(drawCard());
  renderHand($('player-hand'), playerHand);
  await sleep(160);

  dealerHand.push(drawCard(true));
  renderHand($('dealer-hand'), dealerHand);

  updateScores(false);

  if (isBlackjack(playerHand)) {
    setStatus('Checking for Dealer Blackjack…', '');
    await sleep(700);
    await dealerTurn();
  }
}

async function hit() {
  if (gamePhase !== 'playing') return;
  playerHand.push(drawCard());
  renderHand($('player-hand'), playerHand);
  updateScores(false);

  const score = calcScore(playerHand);
  if (score > 21) {
    revealDealerCard();
    const net = -currentBet;
    lastWin = net;
    balance += 0;
    currentBet = 0;
    gamePhase = 'betting';
    updateBankUI();
    setStatus('Bust! You went over 21', 'lose');
    setGameControls('betting');
    return;
  }
  if (score === 21) {
    await stand();
  } else {
    setGameControls('playing');
  }
}

async function stand() {
  if (gamePhase !== 'playing') return;
  gamePhase = 'dealer';
  setGameControls('dealer');
  setStatus('Dealer reveals…', '');
  await sleep(300);
  await dealerTurn();
}

async function doubleDown() {
  if (gamePhase !== 'playing' || playerHand.length !== 2 || balance < currentBet) return;
  balance -= currentBet;
  currentBet *= 2;
  updateBankUI();
  playerHand.push(drawCard());
  renderHand($('player-hand'), playerHand);
  updateScores(false);
  const score = calcScore(playerHand);
  if (score > 21) {
    revealDealerCard();
    lastWin = -currentBet;
    balance += 0;
    currentBet = 0;
    gamePhase = 'betting';
    updateBankUI();
    setStatus('Bust! You went over 21', 'lose');
    setGameControls('betting');
    return;
  }
  await stand();
}

function addBet(amount) {
  if (gamePhase !== 'betting') return;
  if (balance === 0 && currentBet === 0) return;
  const max = balance;
  if (currentBet + amount > max) {
    currentBet = max;
  } else {
    currentBet += amount;
  }
  updateBankUI();
  setGameControls('betting');
}

function clearBet() {
  if (gamePhase !== 'betting') return;
  currentBet = 0;
  updateBankUI();
  setGameControls('betting');
}

$('btn-deal').addEventListener('click', deal);
$('btn-hit').addEventListener('click', hit);
$('btn-stand').addEventListener('click', stand);
$('btn-double').addEventListener('click', doubleDown);
$('clear-bet').addEventListener('click', clearBet);

document.querySelectorAll('.chip[data-value]').forEach(chip => {
  chip.addEventListener('click', () => addBet(parseInt(chip.dataset.value)));
});

buildDeck();
shuffle(deck);
updateBankUI();
setGameControls('betting');
setStatus('Choose your chips and press DEAL', '');