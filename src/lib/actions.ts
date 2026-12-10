'use server'

import { redirect } from "next/navigation"

export const handleSearch = async (formData : FormData) => {
    if (!formData){
        return
    }
    const searchValue = formData.get('search') as string
    redirect(`/?search=${encodeURIComponent(searchValue)}`)
}

const AUDIUS_APP_NAME = 'moodify';
const AUDIUS_FALLBACK_HOST = 'https://api.audius.co';

interface AudiusTrack {
  id: string;
  title: string;
  genre?: string;
  duration?: number;
  release_date?: string | null;
  play_count?: number;
  permalink?: string;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  };
  user?: {
    id: string;
    name: string;
    handle?: string;
    profile_picture?: {
      '150x150'?: string;
      '480x480'?: string;
      '1000x1000'?: string;
    };
  };
}

async function getAudiusHost(): Promise<string> {
  try {
    const res = await fetch(AUDIUS_FALLBACK_HOST, { next: { revalidate: 300 } });
    if (!res.ok) return AUDIUS_FALLBACK_HOST;
    const json = await res.json();
    const hosts: string[] = Array.isArray(json?.data) ? json.data : [];
    return hosts[0] || AUDIUS_FALLBACK_HOST;
  } catch {
    return AUDIUS_FALLBACK_HOST;
  }
}

function mapAudiusTrackToSong(track: AudiusTrack, host: string): Song {
  const artworkEntries: Array<[string, string | undefined]> = [
    ['150x150', track.artwork?.['150x150']],
    ['480x480', track.artwork?.['480x480']],
    ['1000x1000', track.artwork?.['1000x1000']],
  ];

  const images: ImageQuality[] = artworkEntries
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([quality, url]) => ({ quality, url }));

  const artistName = track.user?.name || 'Unknown Artist';
  const trackUrl = track.permalink
    ? `https://audius.co${track.permalink}`
    : `https://audius.co/tracks/${track.id}`;

  const artist: Artist = {
    id: track.user?.id || '',
    name: artistName,
    role: 'primary_artists',
    image: [],
    type: 'artist',
    url: track.user?.handle ? `https://audius.co/${track.user.handle}` : 'https://audius.co',
  };

  return {
    id: track.id,
    name: track.title || 'Untitled',
    type: 'song',
    year: track.release_date ? track.release_date.slice(0, 4) : '',
    releaseDate: track.release_date ?? null,
    duration: track.duration ?? 0,
    label: artistName,
    explicitContent: false,
    playCount: track.play_count ?? 0,
    language: '',
    hasLyrics: false,
    lyricsId: null,
    url: trackUrl,
    copyright: '',
    album: {
      id: track.id,
      name: track.genre || artistName,
      url: trackUrl,
    },
    artists: {
      primary: [artist],
      featured: [],
      all: [artist],
    },
    image: images,
    downloadUrl: [
      {
        quality: '320kbps',
        url: `${host}/v1/tracks/${encodeURIComponent(track.id)}/stream?app_name=${AUDIUS_APP_NAME}`,
      },
    ],
  };
}

export const fetchSongsByQuery = async (searchValue: string): Promise<Song[]> => {
  if (!searchValue?.trim()) return [];

  try {
    const host = await getAudiusHost();
    const endpoint = `${host}/v1/tracks/search?query=${encodeURIComponent(searchValue)}&app_name=${AUDIUS_APP_NAME}`;
    const res = await fetch(endpoint);

    if (!res.ok) {
      console.error(`Failed to fetch songs: ${res.status} ${res.statusText}`);
      return [];
    }

    const { data } = await res.json();
    const tracks: AudiusTrack[] = Array.isArray(data) ? data : [];
    return tracks.map((track) => mapAudiusTrackToSong(track, host));
  } catch (err) {
    console.error('Error fetching songs:', err);
    return [];
  }
};

