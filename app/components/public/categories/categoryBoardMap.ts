import type { Component } from 'vue'
import type { CsrCategoryCode } from '#shared/types/csr'
import LazisContributionBoard from './LazisContributionBoard.vue'
import MealScheduleBoard from './MealScheduleBoard.vue'
import QurbanAnimalBoard from './QurbanAnimalBoard.vue'
import SarprasAssetBoard from './SarprasAssetBoard.vue'
import TeacherSubsidyBoard from './TeacherSubsidyBoard.vue'

/**
 * Open-Closed Principle (OCP) Frontend Category Component Map.
 * Adding a 6th CSR category only requires registering a new board component here
 * without adding conditional chains in pages/index.vue.
 */
export const categoryBoardMap: Record<CsrCategoryCode, Component> = {
  TEACHER_SUBSIDY: TeacherSubsidyBoard,
  SARPRAS_ASSET: SarprasAssetBoard,
  MEAL_SCHEDULE: MealScheduleBoard,
  QURBAN_ANIMAL: QurbanAnimalBoard,
  LAZIS_CONTRIBUTION: LazisContributionBoard,
}
