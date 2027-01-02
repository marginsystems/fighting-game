import type { Training } from '../ui/contracts.ts'
import { isRecord } from '../data.ts'

const EITHER = [true, false]
const CHOICES: Record<keyof Training, readonly unknown[]> = {
  dummy: ['stand', 'crouch', 'jump', 'throw', 'replay', 'fight'],
  guard: ['never', 'after', 'always', 'mixed'],
  drill: ['all', '1', '2', '3', '4', '5', 'off'],
  refill: EITHER,
  meter: EITHER,
  boxes: EITHER,
  numbers: EITHER,
}

export function choose(training: Training, name: string, value: unknown): boolean {
  const known = Object.entries(CHOICES).find(([key]) => key === name)?.[1]
  if (!known?.includes(value)) return false
  Object.assign(training, { [name]: value })
  return true
}

export function practiceFrom(old: unknown): Training {
  const training: Training = {
    drill: 'all',
    dummy: 'stand',
    guard: 'never',
    refill: true,
    meter: true,
    boxes: false,
    numbers: true,
  }
  if (isRecord(old)) for (const [name, value] of Object.entries(old)) choose(training, name, value)
  if (training.dummy === 'replay') training.dummy = 'stand'
  return training
}
