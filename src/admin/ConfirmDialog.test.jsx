import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ConfirmProvider, useConfirm } from "./ConfirmDialog";

// Onay sonucunu ekrana yazan küçük test bileşeni
function Harness({ options }) {
  const confirm = useConfirm();
  const [result, setResult] = React.useState("bekliyor");
  return (
    <>
      <button type="button" onClick={async () => setResult(String(await confirm(options)))}>
        Aç
      </button>
      <output>{result}</output>
    </>
  );
}

const renderHarness = (options) =>
  render(
    <ConfirmProvider>
      <Harness options={options} />
    </ConfirmProvider>
  );

const danger = { title: "GC-2026-001 silinsin mi?", message: "Bu işlem geri alınamaz.", confirmLabel: "Teklifi sil", tone: "danger" };

test("onaylanınca true döner, pencere kapanır ve odak açan düğmeye döner", async () => {
  vi.spyOn(window, "confirm");
  renderHarness(danger);
  const opener = screen.getByRole("button", { name: "Aç" });
  opener.focus();
  fireEvent.click(opener);

  const dialog = await screen.findByRole("alertdialog", { name: "GC-2026-001 silinsin mi?" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(dialog).toHaveAccessibleDescription("Bu işlem geri alınamaz.");
  // Tehlikeli işlemde odak güvenli seçenekte başlar
  expect(screen.getByRole("button", { name: "Vazgeç" })).toHaveFocus();

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Teklifi sil" })));
  expect(screen.getByText("true")).toBeInTheDocument();
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
  expect(window.confirm).not.toHaveBeenCalled();
});

test("Esc, Vazgeç ve arka plana tıklama false döner", async () => {
  renderHarness(danger);
  const open = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Aç" }));
    return screen.findByRole("alertdialog");
  };

  fireEvent.keyDown(await open(), { key: "Escape" });
  expect(await screen.findByText("false")).toBeInTheDocument();

  await open();
  fireEvent.click(screen.getByRole("button", { name: "Vazgeç" }));
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

  const dialog = await open();
  fireEvent.mouseDown(dialog.parentElement); // arka plan
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(screen.getByText("false")).toBeInTheDocument();
});

test("Tab odağı pencerenin içinde döndürür; normal tonda odak onay düğmesinde başlar", async () => {
  renderHarness({ title: "Repodaki sürüm taslağa alınsın mı?", confirmLabel: "Taslağa al" });
  fireEvent.click(screen.getByRole("button", { name: "Aç" }));
  const dialog = await screen.findByRole("alertdialog");
  const confirmButton = screen.getByRole("button", { name: "Taslağa al" });
  const cancelButton = screen.getByRole("button", { name: "Vazgeç" });
  expect(confirmButton).toHaveFocus();

  fireEvent.keyDown(dialog, { key: "Tab" }); // son düğmeden başa
  expect(cancelButton).toHaveFocus();
  fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true }); // ilkten sona
  expect(confirmButton).toHaveFocus();
});
