import { Component, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { logError, shareErrorLog } from '../errorLog';

// Shown when the app can't go on: the collection didn't open, or a screen threw
// while drawing. Uses nothing from the app's theme or store, since those may be
// what broke.
export function ErrorScreen({ title, body, error, onRetry, about }) {
  const dark = useColorScheme() === 'dark';
  const [note, setNote] = useState(null);
  const ink = dark ? '#F2EFE9' : '#1C1A17';
  const paper = dark ? '#161412' : '#FBF9F4';
  const soft = dark ? '#B9B3A8' : '#5E5850';
  const button = (label, onPress, filled) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { borderColor: ink, backgroundColor: filled ? ink : 'transparent', opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[styles.label, { color: filled ? paper : ink }]}>{label}</Text>
    </Pressable>
  );
  return (
    <ScrollView style={{ backgroundColor: paper }} contentContainerStyle={styles.page} testID="error-screen">
      <Text style={[styles.title, { color: ink }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.body, { color: soft }]}>{body}</Text>
      {!!error?.message && (
        <Text style={[styles.detail, { color: soft, borderColor: soft }]} selectable>
          {String(error.message).slice(0, 300)}
        </Text>
      )}
      <View style={styles.actions}>
        {button('再試一次', onRetry, true)}
        {button('匯出錯誤紀錄', async () => {
          try {
            await shareErrorLog(about);
          } catch {
            setNote('無法匯出，請再試一次');
          }
        })}
      </View>
      {!!note && <Text style={[styles.body, { color: soft }]}>{note}</Text>}
    </ScrollView>
  );
}

export class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logError('畫面錯誤', `${error?.message}\n${info?.componentStack || error?.stack || ''}`);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <ErrorScreen
        title="畫面出了問題"
        body="這是畫面的問題，存在手機裡的收藏不受影響。可以再試一次；如果一直出現，請匯出錯誤紀錄。"
        error={error}
        about={this.props.about}
        onRetry={() => this.setState({ error: null })}
      />
    );
  }
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: 32, gap: 16 },
  title: { fontSize: 26, lineHeight: 36, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 26 },
  detail: { fontSize: 13, lineHeight: 20, borderLeftWidth: 2, paddingLeft: 12 },
  actions: { gap: 12, marginTop: 8 },
  button: { minHeight: 52, borderWidth: 1.5, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600' },
});
