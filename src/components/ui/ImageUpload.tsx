import { Upload, X } from 'lucide-react'
import { useId } from 'react'

interface ImageUploadProps {
  label?: string
  values: string[]
  onChange: (values: string[]) => void
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Failed to read image'))
    }
    reader.onerror = () =>
      reject(reader.error ?? new Error('Failed to read image'))
    reader.readAsDataURL(file)
  })
}

export function ImageUpload({
  label = 'Product Images',
  values,
  onChange,
}: ImageUploadProps) {
  const inputId = useId()

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const dataUrls = await Promise.all(Array.from(files).map(readFileAsDataUrl))
    onChange([...values, ...dataUrls])
  }

  const removeImage = (index: number) => {
    onChange(values.filter((_, i) => i !== index))
  }

  return (
    <div className='w-full h-full'>
      {label && (
        <label
          htmlFor={inputId}
          className='block text-sm font-medium text-text-secondary mb-2'
        >
          {label}
        </label>
      )}

      {values.length > 0 && (
        <div className='grid grid-cols-2 gap-2 mb-3'>
          {values.map((src, index) => (
            <div
              key={`${src.slice(0, 32)}-${index}`}
              className='relative aspect-square rounded-lg border border-border overflow-hidden bg-background/50'
            >
              <img
                src={src}
                alt={`Product image ${index + 1}`}
                className='w-full h-full object-cover'
              />
              <button
                type='button'
                onClick={() => removeImage(index)}
                className='absolute top-1 right-1 p-1 rounded-md bg-black/60 text-white hover:bg-red-500/90 transition-colors'
                aria-label={`Remove image ${index + 1}`}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <label
        htmlFor={inputId}
        className='flex flex-col items-center justify-center w-full min-h-[160px] border-2 border-dashed border-border rounded-xl bg-background/50 cursor-pointer hover:border-emerald-500/40 hover:bg-white/[0.02] transition-colors overflow-hidden'
      >
        <Upload size={28} className='text-text-secondary mb-2' />
        <p className='text-sm text-text-secondary text-center px-4'>
          <span className='text-text font-medium'>Click to upload</span> or drag
          and drop
        </p>
        <p className='text-xs text-text-secondary/60 mt-1'>
          PNG, JPG, GIF up to 10MB
        </p>
        <input
          id={inputId}
          type='file'
          multiple
          accept='image/png,image/jpeg,image/gif,image/webp'
          className='sr-only'
          onChange={(e) => {
            void handleFiles(e.target.files)
            e.target.value = ''
          }}
        />
      </label>
    </div>
  )
}
