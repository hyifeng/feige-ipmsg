require('react-native-get-random-values');
const { Buffer } = require('buffer');

if (!global.Buffer) global.Buffer = Buffer;

const { AppRegistry } = require('react-native');
AppRegistry.registerHeadlessTask('FeigeBackground', () => () => new Promise(() => {}));

try {
  const { registerRootComponent } = require('expo');
  const AppModule = require('./App');
  const App = AppModule.default || AppModule;
  registerRootComponent(App);
} catch (error) {
  console.error('[feige] boot error:', error && error.message, error && error.stack);
  throw error;
}
