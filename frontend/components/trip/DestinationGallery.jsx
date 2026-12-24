
import Image from "next/image";

const photos = [
  {
    url: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=700",
    label: "Mountain landscape",
    className: "col-span-2 h-[150px]",
  },
  {
    url: "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=500",
    label: "Mountain lake",
    className: "h-[115px]",
  },
  {
    url: "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=500",
    label: "Mountain peaks",
    className: "h-[115px]",
  },
];

export default function DestinationGallery() {
  return (
    <div className="grid grid-cols-2 gap-2">
      {photos.map((photo, index) => (
        <div
          key={photo.label}
          role="img"
          aria-label={photo.label}
          className={`${photo.className} relative overflow-hidden rounded-xl bg-[#e9eaf0]`}
        >
          <Image
            src={photo.url}
            alt={photo.label}
            fill
            sizes={
              index === 0
                ? "(min-width: 1280px) 350px, 100vw"
                : "(min-width: 1280px) 175px, 50vw"
            }
            className="h-full w-full object-cover transition duration-500 hover:scale-105"
          />

          {index === 2 && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <span className="text-xs font-semibold text-white">
                Show all Photos
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
