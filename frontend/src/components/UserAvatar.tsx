import { useEffect, useState } from 'react';
import { Briefcase, User } from 'lucide-react';
import api from '../lib/api';
import { IdentifyResult } from '../types';

// Student photos come from Perseus and are not part of the identify response:
// they load after the text data so the operator is never blocked waiting on them.
const CACHE_LIMIT = 60;
const photoCache = new Map<number, Promise<string | null>>();

function loadStudentPhoto(studentId: number): Promise<string | null> {
  const cached = photoCache.get(studentId);
  if (cached) return cached;

  const request = api
    .get<{ photo: string | null }>(`/students/${studentId}/photo`)
    .then((res) => res.data.photo)
    .catch(() => {
      photoCache.delete(studentId); // allow a retry on the next render
      return null;
    });

  photoCache.set(studentId, request);
  if (photoCache.size > CACHE_LIMIT) {
    const oldest = photoCache.keys().next().value;
    if (oldest !== undefined) photoCache.delete(oldest);
  }
  return request;
}

const SIZES = {
  sm: { box: 'w-10 h-10 rounded-xl', text: 'text-base', icon: 16 },
  md: { box: 'w-16 h-16 rounded-xl', text: 'text-xl', icon: 24 },
} as const;

interface UserAvatarProps {
  result: IdentifyResult;
  size?: keyof typeof SIZES;
}

export function UserAvatar({ result, size = 'md' }: UserAvatarProps) {
  const { user, user_type } = result;
  const isStudent = user_type === 'student';
  const { box, text, icon } = SIZES[size];

  const [photo, setPhoto] = useState<string | null>(result.photo);
  const [loading, setLoading] = useState(isStudent && !result.photo);
  // Tracks which photo finished decoding. Comparing against the current photo
  // (instead of a boolean reset in the effect) avoids a race: inline photos
  // (employees, from Nasajon) can fire onLoad before the effect runs, and a
  // reset there would leave the image stuck at opacity 0.
  const [readyPhoto, setReadyPhoto] = useState<string | null>(null);
  const imageReady = photo !== null && readyPhoto === photo;

  useEffect(() => {
    setPhoto(result.photo);
    if (!isStudent || result.photo) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    loadStudentPhoto(user.id).then((loaded) => {
      if (!active) return;
      setPhoto(loaded);
      setLoading(false);
    });
    return () => { active = false; };
  }, [user.id, isStudent, result.photo]);

  if (photo) {
    return (
      <div className={`${box} relative overflow-hidden shrink-0 border border-white/60 dark:border-white/10 shadow-sm bg-gray-100 dark:bg-gray-800`}>
        <img
          src={`data:image/jpeg;base64,${photo}`}
          alt={user.name}
          ref={(img) => {
            // A data URI may already be decoded when the element mounts
            if (img?.complete && img.naturalWidth > 0) setReadyPhoto(photo);
          }}
          onLoad={() => setReadyPhoto(photo)}
          className={`w-full h-full object-cover transition-[opacity,transform,filter] duration-300 ease-out ${
            imageReady ? 'opacity-100 scale-100 blur-0' : 'opacity-0 scale-105 blur-sm'
          }`}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Carregando foto"
        className={`${box} relative overflow-hidden shrink-0 border border-white/60 dark:border-white/10 bg-gray-100/80 dark:bg-gray-800/80 backdrop-blur-sm flex items-center justify-center`}
      >
        <User size={icon} className="text-gray-400 dark:text-gray-500 motion-safe:animate-breathe" />
        <div className="absolute inset-0 motion-safe:animate-shimmer bg-gradient-to-r from-transparent via-white/70 dark:via-white/10 to-transparent" />
      </div>
    );
  }

  if (!isStudent) {
    return (
      <div className={`${box} shrink-0 border bg-blue-50 dark:bg-blue-950/40 border-blue-100 dark:border-blue-900 text-blue-400 flex items-center justify-center`}>
        <Briefcase size={icon} />
      </div>
    );
  }

  return (
    <div className={`${box} ${text} shrink-0 border bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-400 dark:text-gray-500 font-semibold flex items-center justify-center animate-fadeIn`}>
      {user.name.charAt(0).toUpperCase()}
    </div>
  );
}
