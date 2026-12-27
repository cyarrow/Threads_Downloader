import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { tagIcon } from '../tagIcons';
import { space, useCollectionTheme } from '../tokens';

// Rendered in Blender (design-system/threads-collection/art). Transparent, with
// their own soft shadow, so they stand on any page colour.
const OBJECTS = {
  star: require('../../../assets/art/obj-star.webp'),
  food: require('../../../assets/art/obj-food.webp'),
  trip: require('../../../assets/art/obj-trip.webp'),
  meme: require('../../../assets/art/obj-meme.webp'),
  pet: require('../../../assets/art/obj-pet.webp'),
  wear: require('../../../assets/art/obj-wear.webp'),
  photo: require('../../../assets/art/obj-photo.webp'),
  music: require('../../../assets/art/obj-music.webp'),
  book: require('../../../assets/art/obj-book.webp'),
  game: require('../../../assets/art/obj-game.webp'),
  sport: require('../../../assets/art/obj-sport.webp'),
  plant: require('../../../assets/art/obj-plant.webp'),
  work: require('../../../assets/art/obj-work.webp'),
  gift: require('../../../assets/art/obj-gift.webp'),
  heart: require('../../../assets/art/obj-heart.webp'),
  life: require('../../../assets/art/obj-life.webp'),
  tag: require('../../../assets/art/obj-tag.webp'),
  box: require('../../../assets/art/obj-box.webp'),
};
const SCENES = {
  prints: require('../../../assets/art/prints.webp'),
  done: require('../../../assets/art/done.webp'),
};
const DESKS = {
  light: require('../../../assets/art/desk-light.webp'),
  dark: require('../../../assets/art/desk-dark.webp'),
};
const RIBBON = require('../../../assets/art/ribbon.webp');

// One object by id. Decorative: the tag's name always stands next to it.
export function ObjectImage({ id, size, style }) {
  return <Image source={OBJECTS[id] || OBJECTS.tag} style={[{ width: size, height: size }, style]} contentFit="contain" accessible={false} />;
}

export function TagObject({ tag, size, style }) {
  return <ObjectImage id={tagIcon(tag)} size={size} style={style} />;
}

// Pictures for empty and finished pages: 'prints' (three prints), 'done' (a stack
// tied with a ribbon), 'shelf' (four objects in a row) or an object's id.
export function Illustration({ name }) {
  if (name === 'shelf') {
    return (
      <View style={styles.shelf}>
        {['star', 'food', 'trip', 'meme'].map((id) => (
          <ObjectImage key={id} id={id} style={styles.shelfObject} />
        ))}
      </View>
    );
  }
  if (SCENES[name]) return <Image source={SCENES[name]} style={styles.scene} contentFit="contain" accessible={false} />;
  return <ObjectImage id={name} size={168} style={styles.object} />;
}

// The lit desk under 相片's prints; nothing in the other themes. First child of a
// screen whose own background is t.background.
export function Desk() {
  const t = useCollectionTheme();
  if (t.depth !== 'desk') return null;
  return <Image source={DESKS[t.scheme]} style={StyleSheet.absoluteFill} contentFit="fill" accessible={false} />;
}

// 精選's bookmark, hanging over a print's top edge.
export function Ribbon({ large }) {
  return <Image source={RIBBON} style={[styles.ribbon, large && styles.ribbonLarge]} contentFit="contain" accessible={false} />;
}

const styles = StyleSheet.create({
  shelf: { flexDirection: 'row', alignSelf: 'stretch', maxWidth: 380, marginHorizontal: -space.sm },
  shelfObject: { flex: 1, aspectRatio: 1 },
  scene: { width: '100%', maxWidth: 300, aspectRatio: 770 / 630, marginLeft: -20, marginVertical: -12 },
  object: { marginLeft: -12 },
  ribbon: { position: 'absolute', top: -8, right: 12, width: 25, height: 65 },
  ribbonLarge: { right: 20, width: 34, height: 88 },
});
