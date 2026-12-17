import { render } from "@/utils/test-utils"
import SaveNat from "../SaveNatConfig"
import userEvent from "@testing-library/user-event"
import { expect } from "vitest"
import { ctx } from "../__mocks__/context"
import { DeviceNatConfigRulesContext } from "../context"
vi.mock("@/features/authorization/permissions/use-permissions", () => ({
  usePermissions: vi.fn(() => ({
    hasPermission: true,
    noPermissionsMessage: undefined,
  })),
}));
describe("Save Nat config", () => {
  it("Should call saveNat from provider upon click", async () => {
    const user = userEvent.setup()
    const { getByText }  = render(
      <DeviceNatConfigRulesContext.Provider value={ctx}>
        <SaveNat />
      </DeviceNatConfigRulesContext.Provider>
    )

    await user.click(getByText("Save"))
    expect(ctx.postConfig).toHaveBeenCalled()
  })
})
