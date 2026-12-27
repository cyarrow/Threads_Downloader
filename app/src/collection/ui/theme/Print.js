import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatImprint } from '../../themes';
import { useCollectionTheme } from '../../tokens';
import { Ribbon } from '../TagObject';

// Paper edge of a print: even on three sides, a little deeper at the bottom.
export const PRINT_EDGE = 6;
export const PRINT_EDGE_BOTTOM = 8;
// Horizontal space a print takes beyond its photo (for screens sizing a pager).
export const PRINT_INSET = PRINT_EDGE * 2;

// Orange date imprint, like a film camera's, from a timestamp (use the post's
// savedAt). A soft glow keeps it readable on light and busy photos. Decorative
// for screen readers: say the date in the screen's own words if it matters.
export function DateImprint({ at, style }) {
  const t = useCollectionTheme();
  const text = formatImprint(at);
  if (!text) return null;
  return (
    <Text
      style={[t.font.imprint, styles.glow, { color: t.stamp, textShadowColor: t.stampGlow }, style]}
      maxFontSizeMultiplier={1.3}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {text}
    </Text>
  );
}

// Small label in a photo's corner: ▶ 影片 (bottom left) or N 張 (top right).
export function PrintLabel({ kind, count }) {
  const t = useCollectionTheme();
  if (kind !== 'video' && !(kind === 'multi' && count > 1)) return null;
  const video = kind === 'video';
  return (
    <View
      style={[styles.label, video ? styles.labelBottomLeft : styles.labelTopRight, { backgroundColor: t.badge }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {video && <Ionicons name="play" size={10} color={t.onBadge} />}
      <Text style={[t.font.caption, { color: t.onBadge }]} maxFontSizeMultiplier={1.3}>
        {video ? '影片' : `${count} 張`}
      </Text>
    </View>
  );
}

// How far a print lies askew on 相片's desk, in degrees: fixed per post, so a card
// keeps its angle while scrolling; a full-row print turns less.
const TILTS = [-1.5, 0.9, -0.7, 1.4, 0.5, -1.1];
export function printTilt(id, wide) {
  let n = 0;
  for (const ch of String(id)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return TILTS[n % TILTS.length] * (wide ? 0.45 : 1);
}

// The sheet of photo paper itself: `color` (default: the print's edge), the theme's
// shadow, and on 相片's desk its tilt and 精選's ribbon.
export function PrintSheet({ color, tilt, ribbon, style, children }) {
  const t = useCollectionTheme();
  const desk = t.depth === 'desk';
  return (
    <View
      style={[
        { backgroundColor: color || t.edge, boxShadow: t.printShadow, borderRadius: t.radius.xs },
        desk && !!tilt && { transform: [{ rotate: `${tilt}deg` }] },
        style,
      ]}
    >
      {children}
      {desk && !!ribbon && <Ribbon large={ribbon === 'large'} />}
    </View>
  );
}

// A photo shown as a print in themes with `t.printFrame` (底片): paper edge,
// a soft shadow, square corners, the savedAt date imprint bottom right and an
// optional ▶ 影片 / N 張 label. In 雜誌 nothing is printed over a photo, so it just
// clips the photo to the theme's small corner radius.
// Children fill the inner box (give the image width '100%' and an aspect ratio,
// or an explicit size). `imprint={false}` hides the date (e.g. while a video plays
// under native controls). `kind`: 'video' | 'multi' | null, with `count`.
// `note`: the user's note (one line), written by hand on the bottom edge, which
// grows to hold it (底片 only; 雜誌 shows notes under the card instead).
// `footer`: what is written on the edge under the photo; `tilt`, `ribbon`: PrintSheet.
export function Print({ savedAt, kind, count, imprint = true, note, footer, tilt, ribbon, style, children }) {
  const t = useCollectionTheme();
  if (!t.printFrame) {
    return <View style={[{ borderRadius: t.radius.xs, overflow: 'hidden' }, style]}>{children}</View>;
  }
  return (
    <PrintSheet tilt={tilt} ribbon={ribbon} style={[styles.frame, style]}>
      <View style={[styles.inner, { borderRadius: t.radius.xs }]}>
        {children}
        <PrintLabel kind={kind} count={count} />
        {imprint && (
          <View style={styles.imprint} pointerEvents="none">
            <DateImprint at={savedAt} />
          </View>
        )}
      </View>
      {!!note && (
        <Text style={[t.font.hand, styles.note, { color: t.onEdge }]} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no">
          {note}
        </Text>
      )}
      {footer}
    </PrintSheet>
  );
}

const styles = StyleSheet.create({
  frame: {
    padding: PRINT_EDGE,
    paddingBottom: PRINT_EDGE_BOTTOM,
  },
  inner: { overflow: 'hidden' },
  // Handwriting on the wide bottom edge, like a caption on an instant photo.
  note: { paddingTop: 5, paddingHorizontal: 2, marginBottom: -2 },
  glow: { textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 },
  imprint: { position: 'absolute', right: 8, bottom: 6 },
  label: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2 },
  labelBottomLeft: { left: 6, bottom: 6 },
  labelTopRight: { right: 6, top: 6 },
});
