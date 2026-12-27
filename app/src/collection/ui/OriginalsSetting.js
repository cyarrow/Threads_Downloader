import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { sizeLabel } from '../originalsModel';
import { useCollection } from '../store';
import { TOUCH, icon, space, useCollectionTheme } from '../tokens';

// 設定 › 備份 › 精選保存原檔: a switch, how much space the files take, and 清除
// (asks once more, since a deleted post's files can't be fetched again).
export function OriginalsSettingRow() {
  const t = useCollectionTheme();
  const { posts, keepsOriginals: on, setKeepOriginals, clearOriginals, originalsSize } = useCollection();
  const [asking, setAsking] = useState(false);
  const kept = posts.filter((p) => p.originals?.some(Boolean)).length;
  const toggle = () => {
    setAsking(false);
    setKeepOriginals(!on);
  };
  const action = (label, onPress, color) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[t.font.label, { color }]}>{label}</Text>
    </Pressable>
  );
  return (
    <View>
      <Pressable
        onPress={toggle}
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        aria-checked={on} // react-native-web reads only the aria-* form
        accessibilityLabel="精選保存原檔"
        accessibilityHint="把精選貼文的圖片和影片存在手機裡，原作者刪文後還看得到"
        style={({ pressed }) => [styles.row, { borderRadius: t.radius.sm }, pressed && { backgroundColor: t.muted }]}
      >
        <Ionicons name="star-outline" size={icon.lg} color={t.foreground} />
        <View style={styles.flex}>
          <Text style={[t.font.body, { color: t.foreground }]}>精選保存原檔</Text>
          <Text style={[t.font.meta, { color: t.mutedForeground }]}>原作者刪文後，圖片和影片還看得到。影片會用掉流量和空間</Text>
        </View>
        <Switch
          value={on}
          onValueChange={toggle}
          trackColor={{ true: t.primary, false: t.mutedForeground }}
          thumbColor={on ? t.onPrimary : t.onBadge}
          activeThumbColor={t.onPrimary}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </Pressable>
      {kept > 0 && (
        <View style={styles.usage}>
          <Text style={[t.font.meta, styles.flex, { color: asking ? t.danger : t.mutedForeground }]} accessibilityLiveRegion="polite">
            {asking ? '已刪除的原貼文會找不回來，確定清除？' : `已保存 ${kept} 篇 · ${sizeLabel(originalsSize())}`}
          </Text>
          {asking && action('取消', () => setAsking(false), t.mutedForeground)}
          {action(asking ? '確定清除' : '清除', () => {
            if (asking) clearOriginals();
            setAsking(!asking);
          }, asking ? t.danger : t.accent)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.sm, paddingVertical: space.sm },
  usage: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.sm + icon.lg + space.lg },
  action: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center', alignItems: 'center', paddingHorizontal: space.sm },
});
