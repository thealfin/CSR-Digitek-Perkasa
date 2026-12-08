import type { CsrCategoryCode, PublicCsrItem } from '../../../shared/types/csr'
import { ValidationError } from '../ports/CsrPorts'
import type { CsrCategoryHandler } from './CsrCategoryHandler'
import { LazisContributionHandler } from './LazisContributionHandler'
import { MealScheduleHandler } from './MealScheduleHandler'
import { QurbanAnimalHandler } from './QurbanAnimalHandler'
import { SarprasAssetHandler } from './SarprasAssetHandler'
import { StudentScholarshipHandler } from './StudentScholarshipHandler'
import { TeacherSubsidyHandler } from './TeacherSubsidyHandler'

/**
 * Open-Closed Principle (OCP) Category Registry
 * Eliminates giant switch/if-else blocks across catalog, admin CRUD, and submission conversion.
 */
export class CsrCategoryRegistry {
  private readonly handlers = new Map<CsrCategoryCode, CsrCategoryHandler<CsrCategoryCode, PublicCsrItem>>()

  register<C extends CsrCategoryCode, TPublic extends PublicCsrItem>(
    handler: CsrCategoryHandler<C, TPublic>,
  ): this {
    this.handlers.set(
      handler.code,
      handler as unknown as CsrCategoryHandler<CsrCategoryCode, PublicCsrItem>,
    )
    return this
  }

  get<C extends CsrCategoryCode>(code: C): CsrCategoryHandler<C, PublicCsrItem> {
    const handler = this.handlers.get(code)
    if (!handler) {
      throw new ValidationError(`Kategori CSR tidak dikenali: ${String(code)}`)
    }
    return handler as unknown as CsrCategoryHandler<C, PublicCsrItem>
  }

  has(code: string): code is CsrCategoryCode {
    return this.handlers.has(code as CsrCategoryCode)
  }

  getAll(): CsrCategoryHandler<CsrCategoryCode, PublicCsrItem>[] {
    return Array.from(this.handlers.values())
  }
}

export function createDefaultCsrCategoryRegistry(): CsrCategoryRegistry {
  return new CsrCategoryRegistry()
    .register(new TeacherSubsidyHandler())
    .register(new StudentScholarshipHandler())
    .register(new SarprasAssetHandler())
    .register(new MealScheduleHandler())
    .register(new QurbanAnimalHandler())
    .register(new LazisContributionHandler())
}
