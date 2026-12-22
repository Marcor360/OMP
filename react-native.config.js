// App Check nativo es opt-in por build. Sin la bandera, los módulos de React Native
// Firebase no se enlazan y el binario queda igual que antes. iOS permanece excluido:
// ver docs/app-check-native-implementation.md.
const isNativeAppCheckEnabled = process.env.EXPO_PUBLIC_FIREBASE_APPCHECK_NATIVE === '1';

const platforms = isNativeAppCheckEnabled ? { ios: null } : { android: null, ios: null };

module.exports = {
  dependencies: {
    '@react-native-firebase/app': { platforms },
    '@react-native-firebase/app-check': { platforms },
  },
};
