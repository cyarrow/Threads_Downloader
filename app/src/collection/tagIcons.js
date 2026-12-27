// The 3D object standing for a 大標籤 (pure data; the images are in ui/TagObject.js).
// A tag shows the one the user picked in 標籤管理, else one its name suggests, else
// the plain paper tag. `words`: found anywhere in the name, first match wins.
export const TAG_ICONS = [
  { id: 'star', name: '手燈', words: ['追星', '偶像', '演唱會', '應援', '明星', 'idol', 'kpop'] },
  { id: 'food', name: '拉麵', words: ['美食', '餐', '食譜', '料理', '小吃', '甜點', '吃', '飲食'] },
  { id: 'trip', name: '行李箱', words: ['旅', '景點', '出國', '住宿', '飯店', '機票'] },
  { id: 'meme', name: '怪表情', words: ['梗', '迷因', '搞笑', '好笑', '笑話', 'meme'] },
  { id: 'pet', name: '貓咪', words: ['寵物', '貓', '狗', '毛孩', '動物'] },
  { id: 'wear', name: 'T 恤', words: ['穿搭', '衣', '時尚', '服裝', '美妝', '髮型'] },
  { id: 'photo', name: '相機', words: ['攝影', '拍照', '相機', '風景', '照片'] },
  { id: 'music', name: '耳機', words: ['音樂', '歌', 'podcast', '樂團', '聽'] },
  { id: 'book', name: '書', words: ['閱讀', '書', '學習', '語錄', '文章', '筆記', '英文', '日文', '知識'] },
  { id: 'game', name: '手把', words: ['遊戲', '電玩', '動漫', '動畫', 'switch', 'steam'] },
  { id: 'sport', name: '籃球', words: ['運動', '健身', '籃球', '棒球', '跑步', '瑜伽', '球'] },
  { id: 'plant', name: '盆栽', words: ['植物', '居家', '家居', '裝潢', '佈置', '園藝', '收納'] },
  { id: 'work', name: '筆電', words: ['工作', '職場', '科技', '程式', 'ai', '設計', '電腦', '理財'] },
  { id: 'gift', name: '禮物', words: ['禮物', '購物', '好物', '優惠', '開箱', '想買', '生日'] },
  { id: 'heart', name: '愛心', words: ['喜歡', '最愛', '愛', '感情', '健康'] },
  { id: 'life', name: '馬克杯', words: ['生活', '日常', '咖啡', '心情'] },
  { id: 'tag', name: '紙標籤', words: [] },
];
const IDS = new Set(TAG_ICONS.map((i) => i.id));

export const isTagIcon = (id) => typeof id === 'string' && IDS.has(id);

// Latin words must stand alone ("ai" is not in "Taipei").
const hit = (name, word) => (/^[a-z]+$/.test(word) ? new RegExp(`(^|[^a-z])${word}([^a-z]|$)`).test(name) : name.includes(word));

export function tagIcon(tag) {
  if (isTagIcon(tag?.icon)) return tag.icon;
  const name = (tag?.name || '').toLowerCase();
  return TAG_ICONS.find((i) => i.words.some((w) => hit(name, w)))?.id || 'tag';
}
