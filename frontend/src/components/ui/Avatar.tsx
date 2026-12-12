import { Users } from "lucide-react";

const colors = [
  ["#d7e5ff", "#315b9b"],
  ["#cce8df", "#28685a"],
  ["#f4d7df", "#9d4260"],
  ["#e4d9f8", "#7651a5"],
  ["#f4e4c4", "#946a25"],
  ["#d5e8cd", "#46743c"],
];

interface AvatarProps {
  name: string;
  avatar?: string | null;
  size?: number;
  group?: boolean;
  online?: boolean;
}

export default function Avatar({
  name,
  avatar,
  size = 44,
  group = false,
  online = false,
}: AvatarProps) {
  const safeName = name || "Unknown";

  const initials = safeName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const hash = Array.from(safeName).reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0
  );

  const palette: Record<string, string[]> = {
    blue: colors[0],
    teal: colors[1],
    rose: colors[2],
    purple: colors[3],
    orange: colors[4],
    green: colors[5],
  };

  const [background, color] =
    palette[avatar || ""] || colors[hash % colors.length];

  const hasImage = Boolean(
    avatar && /^https?:\/\//.test(avatar)
  );

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
    >
      <div
        className="flex h-full w-full items-center justify-center overflow-hidden rounded-full font-medium"
        style={{
          backgroundColor: background,
          color,
          fontSize: size * 0.34,
        }}
      >
        {hasImage ? (
          <img
            src={avatar!}
            alt={safeName}
            className="h-full w-full object-cover"
          />
        ) : group ? (
          <Users size={size * 0.45} />
        ) : (
          initials
        )}
      </div>

      {online && (
        <span
          className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-green-500"
          style={{
            width: size * 0.27,
            height: size * 0.27,
          }}
        />
      )}
    </div>
  );
}
