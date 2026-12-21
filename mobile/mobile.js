// Native back navigation closes the current game dialog first.
const nativeApp = window.Capacitor?.Plugins?.App;
if (nativeApp) {
  nativeApp.addListener('backButton', () => {
    const dialog = document.querySelector('dialog[open]');
    if (dialog) { dialog.close(); return; }
    if (typeof online !== 'undefined' && online) { roomInfo(); return; }
    if (S.players.length) { pause(); return; }
    if (window.Capacitor?.getPlatform() === 'android') nativeApp.exitApp();
  });
  nativeApp.addListener('appStateChange', ({isActive}) => {
    if (isActive && typeof pollRoom === 'function') pollRoom();
  });
}
const privacyLink = document.createElement('footer');
privacyLink.className = 'mobile-footer';
privacyLink.innerHTML = '<a href="./privacy.html">Privacy policy</a>';
document.body.append(privacyLink);
