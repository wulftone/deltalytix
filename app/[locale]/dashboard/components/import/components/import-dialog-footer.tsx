'use client'

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useEffect, useState } from "react"
import { useI18n } from "@/locales/client"
import { ImportType } from "../import-type-selection"
import { platforms } from "../config/platforms"
import { Step } from "../import-button"

interface ImportDialogFooterProps {
  step: Step
  importType: ImportType
  onBack: () => void
  onNext: () => void
  isSaving: boolean
  isNextDisabled?: boolean
}

export function ImportDialogFooter({
  step,
  importType,
  onBack,
  onNext,
  isSaving,
  isNextDisabled
}: ImportDialogFooterProps) {
  const t = useI18n()
  const platform = platforms.find(p => p.type === importType) || platforms.find(p => p.platformName === 'csv-ai')
  if (!platform) return null

  const currentStep = platform.steps.find(s => s.id === step)
  if (!currentStep) return null

  const currentStepIndex = platform.steps.findIndex(s => s.id === step)

  const getNextButtonText = () => {
    if (isSaving) return t('import.button.saving')
    if (currentStep.isLastStep) {
      return t('import.button.save')
    }
    return t('import.button.next')
  }

  const isSyncStep = currentStepIndex === 0 && (importType === 'rithmic-sync' || importType === 'tradovate-sync' || importType === 'dxfeed-sync')

  const [showNextPulse, setShowNextPulse] = useState(false)

  useEffect(() => {
    if (currentStepIndex === 0 && importType && importType !== '' && !isSyncStep) {
      setShowNextPulse(true)
      const timer = setTimeout(() => setShowNextPulse(false), 3000)
      return () => clearTimeout(timer)
    }
  }, [currentStepIndex, importType, isSyncStep])

  return (
    <div className="flex-none p-4 border-t bg-background/95 backdrop-blur-sm supports-backdrop-filter:bg-background/60 h-[68px]">
      <div className="flex justify-end items-center gap-4">
        {currentStepIndex > 0 && (
          <Button 
            variant="outline" 
            onClick={onBack}
            className="w-fit min-w-[100px]"
          >
            {t('import.button.back')}
          </Button>
        )}
        <div className="relative">
          {showNextPulse && (
            <span className="absolute -inset-1 rounded-md bg-primary/20 animate-ping pointer-events-none" />
          )}
          <Button
            onClick={onNext}
            className={cn(
              "w-fit min-w-[100px] relative",
              isSyncStep && "invisible"
            )}
            disabled={isNextDisabled}
          >
            {getNextButtonText()}
          </Button>
        </div>
      </div>
    </div>
  )
} 