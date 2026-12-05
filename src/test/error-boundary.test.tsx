import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "@/components/ErrorBoundary";

function ThrowOnRender({ shouldThrow, value }: { shouldThrow: boolean; value?: unknown }) {
  if (shouldThrow) {
    throw value ?? new Error("Boom during render");
  }
  return <div>Recovered workspace</div>;
}

describe("ErrorBoundary", () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    errorSpy.mockRestore();
  });

  it("renders children normally when no error is thrown", () => {
    render(
      <ErrorBoundary>
        <div>Healthy app</div>
      </ErrorBoundary>,
    );

    expect(screen.getByText("Healthy app")).toBeInTheDocument();
  });

  it("displays a clear fallback view and error message when a child throws", () => {
    const onError = vi.fn();

    render(
      <ErrorBoundary name="test_root" onError={onError}>
        <ThrowOnRender shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("Boom during render")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go home/i })).toHaveAttribute("href", "/");
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("toggles technical stack details when requested", () => {
    render(
      <ErrorBoundary>
        <ThrowOnRender shouldThrow={true} />
      </ErrorBoundary>,
    );

    const toggle = screen.getByRole("button", { name: /show technical details/i });
    fireEvent.click(toggle);

    expect(screen.getByRole("button", { name: /hide technical details/i })).toBeInTheDocument();
    expect(screen.getByText(/ThrowOnRender/)).toBeInTheDocument();
  });

  it("recovers when Try again is clicked and invokes onReset", () => {
    let shouldThrow = true;
    const onReset = vi.fn(() => {
      shouldThrow = false;
    });

    function FlakyChild() {
      if (shouldThrow) throw new Error("Transient render error");
      return <div>Recovered workspace</div>;
    }

    render(
      <ErrorBoundary onReset={onReset}>
        <FlakyChild />
      </ErrorBoundary>,
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Recovered workspace")).toBeInTheDocument();
  });

  it("resets automatically when resetKeys change", () => {
    const { rerender } = render(
      <ErrorBoundary resetKeys={["/broken"]}>
        <ThrowOnRender shouldThrow={true} />
      </ErrorBoundary>,
    );

    expect(screen.getByText("Something went wrong")).toBeInTheDocument();

    rerender(
      <ErrorBoundary resetKeys={["/healthy"]}>
        <ThrowOnRender shouldThrow={false} />
      </ErrorBoundary>,
    );

    expect(screen.getByText("Recovered workspace")).toBeInTheDocument();
  });

  it("handles non-Error thrown values gracefully", () => {
    render(
      <ErrorBoundary>
        <ThrowOnRender shouldThrow={true} value="String failure" />
      </ErrorBoundary>,
    );

    expect(screen.getByText("String failure")).toBeInTheDocument();
  });
});
