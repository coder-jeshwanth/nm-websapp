import nmLogo from '@/assets/NM_logo.png'
import { useAppSettings } from '@/hooks/useAppSettings'

interface LogoProps {
  size?: 'sm' | 'md' | 'lg'
  showText?: boolean
}

const sizes = {
  sm: { box: 'w-8 h-8', title: 'text-sm' },
  md: { box: 'w-10 h-10', title: 'text-base' },
  lg: { box: 'w-16 h-16', title: 'text-2xl' },
}

export function Logo({ size = 'md', showText = true }: LogoProps) {
  const s = sizes[size]
  const { brand } = useAppSettings()

  return (
    <div className='flex items-center gap-3'>
      <div className={`${s.box} flex items-center justify-center shrink-0`}>
        <img
          src={nmLogo}
          alt='National Mobile Bangalore'
          className='w-full h-full object-contain'
        />
      </div>

      {showText && (
        <div>
          <h1 className={`font-bold text-text ${s.title}`}>
            {brand.companyName}
          </h1>
          <p className='text-xs text-text-secondary'>{brand.tagline}</p>
        </div>
      )}
    </div>
  )
}
