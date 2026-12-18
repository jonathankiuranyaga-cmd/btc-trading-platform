export const SUPPORTED_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];

export function getInitialSymbol() {
  const savedSymbol = window.localStorage.getItem('selectedSymbol');
  return SUPPORTED_SYMBOLS.includes(savedSymbol) ? savedSymbol : 'BTCUSDT';
}
