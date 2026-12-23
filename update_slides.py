"""Робот сайта: раз в час забирает свежие посты из Telegram-канала.

Что он делает:
  slides.json  - кадры для галереи на главной (последние MAX_ITEMS картинок и видео)
  news.json    - лента новостей (последние MAX_NEWS постов с текстом и датой)
  media/tg/    - сами картинки: лежат на сайте и открываются даже без Telegram

Эти файлы не нужно править руками: робот перезапишет их при следующем запуске.
"""
import json
import os
import re
import time
import urllib.request

from bs4 import BeautifulSoup

CHANNEL = 'MSVgame'
MAX_ITEMS = 30
MAX_NEWS = 20
MAX_PAGES = 5
MEDIA_DIR = 'media/tg'
HEADERS = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'}


def get(url, tries=3):
    for attempt in range(1, tries + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=30) as r:
                return r.read()
        except Exception:
            if attempt == tries:
                raise
            time.sleep(2 * attempt)


def bg(el):
    m = re.search(r"url\(['\"]?([^'\")]+)['\"]?\)", (el.get('style') if el else '') or '')
    return m.group(1) if m else ''


def parse(html):
    """Разбирает страницу канала: возвращает посты сверху вниз и номера сообщений."""
    posts, ids = [], []
    for msg in BeautifulSoup(html, 'html.parser').select('.tgme_widget_message[data-post]'):
        post = msg['data-post']
        ids.append(int(post.split('/')[-1]))
        if 'service_message' in msg.get('class', []):
            continue
        link = 'https://t.me/' + post
        text_el = msg.select_one('.js-message_text') or msg.select_one('.tgme_widget_message_text')
        text = ''
        if text_el:
            for br in text_el.find_all('br'):
                br.replace_with('\n')
            text = text_el.get_text().strip()
        time_el = msg.select_one('.tgme_widget_message_date time')
        media = []
        for a in msg.select('a.tgme_widget_message_photo_wrap, a.tgme_widget_message_video_player'):
            video = 'tgme_widget_message_video_player' in a.get('class', [])
            picture = bg(a.select_one('.tgme_widget_message_video_thumb') if video else a)
            if picture:
                item = {
                    'type': 'video' if video else 'image',
                    'src': picture,
                    'link': re.sub(r'\?single$', '', a.get('href') or link),
                }
                if video:
                    length = a.select_one('.message_video_duration')
                    item['time'] = length.get_text(strip=True) if length else ''
                    # большие видео Telegram не проигрывает на чужих сайтах, их открываем в самом Telegram
                    item['big'] = 'not_supported' in a.get('class', [])
                media.append(item)
        if text or media:
            posts.append({
                'id': ids[-1],
                'date': time_el.get('datetime') if time_el else '',
                'link': link,
                'text': text,
                'media': media,
            })
    return posts, ids


def jpeg_size(data):
    i = 2
    while i < len(data) - 9:
        if data[i] != 0xFF:
            i += 1
            continue
        if 0xC0 <= data[i + 1] <= 0xCF and data[i + 1] not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(data[i + 7:i + 9], 'big'), int.from_bytes(data[i + 5:i + 7], 'big')
        i += 2 + int.from_bytes(data[i + 2:i + 4], 'big')
    return 0, 0


def store(item, taken):
    """Кладёт картинку на сайт. Если не вышло, оставляет ссылку на Telegram до следующего запуска."""
    name = item['link'].rstrip('/').split('/')[-1] + ('v' if item['type'] == 'video' else '')
    if name in taken:
        name += '-%d' % (len(taken) + 1)
    path = '%s/%s.jpg' % (MEDIA_DIR, name)
    try:
        if os.path.exists(path):
            with open(path, 'rb') as f:
                data = f.read()
        else:
            data = get(item['src'])
            if not data.startswith(b'\xff\xd8'):
                raise ValueError('не JPEG')
            os.makedirs(MEDIA_DIR, exist_ok=True)
            with open(path, 'wb') as f:
                f.write(data)
        taken.add(name)
        item['src'] = path
        item['w'], item['h'] = jpeg_size(data)
    except Exception as e:
        print('Не удалось сохранить', item['link'], e)


def write(name, data):
    with open(name, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')


def main():
    posts = []
    url = 'https://t.me/s/' + CHANNEL
    for _ in range(MAX_PAGES):
        page, ids = parse(get(url).decode('utf-8'))
        posts += reversed(page)
        if not ids or min(ids) <= 1:
            break
        if len(posts) >= MAX_NEWS and sum(len(p['media']) for p in posts) >= MAX_ITEMS:
            break
        url = 'https://t.me/s/%s?before=%d' % (CHANNEL, min(ids))

    slides = [(m, p) for p in posts for m in p['media']][:MAX_ITEMS]
    news = posts[:MAX_NEWS]
    if not slides:
        raise SystemExit('no media found')

    taken = set()
    needed = [m for m, _ in slides] + [m for p in news for m in p['media']]
    for item in {id(m): m for m in needed}.values():
        store(item, taken)

    write('slides.json', [dict(m, text=p['text'], date=p['date']) for m, p in slides])
    write('news.json', news)

    # Картинки, которых больше нет ни в галерее, ни в новостях
    for name in os.listdir(MEDIA_DIR) if os.path.isdir(MEDIA_DIR) else []:
        if re.fullmatch(r'\d+v?(-\d+)?\.jpg', name) and name[:-4] not in taken:
            os.remove(os.path.join(MEDIA_DIR, name))


if __name__ == '__main__':
    main()
