import type {
  LifecycleParticipant,
  LifecyclePhase,
  LifecycleRegistration,
} from './types'

export class LifecycleManager {
  private readonly registrations: LifecycleRegistration[] = []

  public register(name: string, instance: LifecycleParticipant): void {
    this.registrations.push({ name, instance })
  }

  public async runPhase(phase: Exclude<LifecyclePhase, 'update'>): Promise<void> {
    const registrations =
      phase === 'dispose'
        ? [...this.registrations].reverse()
        : this.registrations

    for (const registration of registrations) {
      const hook = registration.instance[phase]
      if (!hook) {
        continue
      }

      await hook.call(registration.instance)
    }
  }

  public getRegistrations(): ReadonlyArray<LifecycleRegistration> {
    return this.registrations
  }
}
