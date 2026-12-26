import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';

// 登出 Threads: mounting this forgets the Threads session on this phone, then
// calls `onDone`. The app has no cookie API of its own; the WebView's `incognito`
// clears every cookie of the app (Android's cookie store is shared by all its
// WebViews), and the only ones it has are Threads' and Instagram's login.
export function SessionCleaner({ onDone }) {
  return (
    <WebView
      incognito
      source={{ html: '<!doctype html><title>.</title>' }}
      onLoadEnd={onDone}
      style={styles.hidden}
      containerStyle={styles.hidden}
    />
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
