import React, { useEffect, useRef } from 'react';
import 'emoji-picker-element';
import catalogUrl from 'emoji-picker-element-data/en/emojibase/data.json?url';

export default function EmojiMenu({ onSelect }) {
  const picker = useRef(null);
  useEffect(() => {
    const element = picker.current;
    const select = event => onSelect(event.detail.unicode);
    element.addEventListener('emoji-click', select);
    return () => element.removeEventListener('emoji-click', select);
  }, [onSelect]);
  return <emoji-picker ref={picker} data-source={catalogUrl} class="chat-emojis" />;
}
