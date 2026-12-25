"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Loader2,
  MapPin,
  Minus,
  Plus,
  Receipt,
  ShoppingBag,
  Store,
  Wallet,
} from "lucide-react";
import { formatPaise, UiCopy } from "@/domain/locales";
import { CommerceAction, CommerceState } from "@/domain/reducer";
import {
  CommerceScenarioManifest,
  PAYMENT_OPTION_LABELS,
  PaymentOption,
} from "@/domain/scenario-schema";

export function CommerceSimulator({
  scenario,
  state,
  copy,
  busy,
  onDispatch,
}: {
  scenario: CommerceScenarioManifest;
  state: CommerceState;
  copy: UiCopy;
  busy: boolean;
  onDispatch: (action: CommerceAction) => void;
}) {
  const [view, setView] = useState<"menu" | "checkout">("menu");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const categories = [
    "All",
    ...Array.from(new Set(scenario.variables.products.map((p) => p.category))),
  ];

  const visibleProducts =
    selectedCategory === "All"
      ? scenario.variables.products
      : scenario.variables.products.filter((p) => p.category === selectedCategory);

  const cartLines = scenario.variables.products.filter((p) => (state.cart[p.id] ?? 0) > 0);

  return (
    <section className="surface-panel overflow-hidden">
      {/* Realistic Store App Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] px-5 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
            <Store className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-[var(--ink-primary)]">
              {scenario.variables.shopName}
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">
              Delivery · Practice storefront
            </p>
          </div>
        </div>

        {/* App View Switcher: Menu vs Cart & Checkout */}
        <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5">
          <button
            type="button"
            onClick={() => setView("menu")}
            className={`rounded-[5px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              view === "menu"
                ? "bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            Catalogue
          </button>
          <button
            type="button"
            onClick={() => setView("checkout")}
            className={`inline-flex items-center gap-1.5 rounded-[5px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              view === "checkout"
                ? "bg-[var(--surface-card)] text-[var(--ink-primary)] shadow-[var(--shadow-xs)]"
                : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Cart ({state.totals.totalItemCount})</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: PRODUCT CATALOGUE */}
      {view === "menu" ? (
        <div className="p-5 space-y-5">
          {/* Category Filter Bar */}
          {categories.length > 2 && (
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const active = cat === selectedCategory;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      active
                        ? "bg-[var(--accent-primary)] text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}

          {/* Product Catalogue List */}
          <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            {visibleProducts.map((product) => {
              const qty = state.cart[product.id] ?? 0;
              return (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-4 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                      {product.category}
                    </span>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      {product.label}
                    </p>
                    {product.description && (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {product.description}
                      </p>
                    )}
                    <p className="pt-1 text-sm font-semibold text-[var(--ink-primary)]">
                      {formatPaise(product.unitPricePaise)}
                    </p>
                  </div>

                  {qty === 0 ? (
                    <button
                      type="button"
                      disabled={state.submitted || busy}
                      onClick={() =>
                        onDispatch({ type: "INCREMENT_ITEM", productId: product.id })
                      }
                      aria-label={`Add one ${product.label}`}
                      className="btn-secondary px-4 py-2 text-xs font-semibold text-[var(--accent-primary)] border-[var(--accent-primary-border)] hover:bg-[var(--accent-primary-soft)] cursor-pointer min-h-[40px]"
                    >
                      + Add
                    </button>
                  ) : (
                    <div className="inline-flex items-center rounded-[var(--radius-md)] border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]">
                      <button
                        type="button"
                        disabled={state.submitted || busy}
                        onClick={() =>
                          onDispatch({ type: "DECREMENT_ITEM", productId: product.id })
                        }
                        aria-label={`Remove one ${product.label}`}
                        className="flex h-10 w-10 items-center justify-center text-[var(--accent-primary)] hover:bg-[var(--accent-primary-border)]/40 rounded-l-[var(--radius-md)] cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span
                        className="w-7 text-center text-sm font-semibold text-[var(--ink-primary)]"
                        aria-live="polite"
                      >
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={state.submitted || busy || qty >= product.maxQuantity}
                        onClick={() =>
                          onDispatch({ type: "INCREMENT_ITEM", productId: product.id })
                        }
                        aria-label={`Add one ${product.label}`}
                        className="flex h-10 w-10 items-center justify-center text-[var(--accent-primary)] hover:bg-[var(--accent-primary-border)]/40 rounded-r-[var(--radius-md)] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Sticky-style Bottom Cart Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[var(--ink-primary)]">
                {state.totals.totalItemCount === 0
                  ? "Your cart is empty"
                  : `${state.totals.totalItemCount} item${state.totals.totalItemCount === 1 ? "" : "s"} · ${formatPaise(state.totals.itemsSubtotalPaise)}`}
              </p>
              <p className="text-xs text-[var(--ink-muted)]">
                Delivery &amp; fees shown at checkout
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView("checkout")}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium cursor-pointer"
            >
              <span>View Cart &amp; Checkout</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* VIEW 2: CART & CHECKOUT */
        <div className="p-5 space-y-5">
          {/* Cart Line Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
                Order items
              </h3>
              <button
                type="button"
                onClick={() => setView("menu")}
                className="text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                + Add more items
              </button>
            </div>

            {cartLines.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] p-5 text-center text-sm text-[var(--ink-muted)]">
                No items in cart yet. Return to the catalogue to add items.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-md)] border border-[var(--border-subtle)]">
                {cartLines.map((product) => {
                  const qty = state.cart[product.id] ?? 0;
                  return (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--ink-primary)]">
                          {product.label}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {formatPaise(product.unitPricePaise)} each
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                          <button
                            type="button"
                            disabled={state.submitted || busy}
                            onClick={() =>
                              onDispatch({ type: "DECREMENT_ITEM", productId: product.id })
                            }
                            aria-label={`Remove one ${product.label}`}
                            className="flex h-8 w-8 items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-semibold text-[var(--ink-primary)]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            disabled={state.submitted || busy || qty >= product.maxQuantity}
                            onClick={() =>
                              onDispatch({ type: "INCREMENT_ITEM", productId: product.id })
                            }
                            aria-label={`Add one ${product.label}`}
                            className="flex h-8 w-8 items-center justify-center text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <span className="w-14 text-right text-sm font-semibold text-[var(--ink-primary)]">
                          {formatPaise(qty * product.unitPricePaise)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Delivery Address Selector */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              <MapPin className="h-3.5 w-3.5" />
              <span>Deliver to</span>
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {scenario.variables.addresses.map((addr) => {
                const selected = state.selectedAddressId === addr.id;
                return (
                  <button
                    key={addr.id}
                    type="button"
                    disabled={state.submitted || busy}
                    onClick={() => onDispatch({ type: "SELECT_ADDRESS", addressId: addr.id })}
                    aria-pressed={selected}
                    className={`rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <p className="text-sm font-medium text-[var(--ink-primary)]">{addr.label}</p>
                    <p className="text-xs text-[var(--ink-muted)]">{addr.detail}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Expandable Itemized Bill Breakdown */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] overflow-hidden">
            <button
              type="button"
              disabled={state.submitted || busy}
              onClick={() => onDispatch({ type: "INSPECT_BILL" })}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Receipt className="h-4 w-4 text-[var(--accent-primary)]" />
                <span>
                  {state.hasInspectedBill ? "Bill details" : "View full bill breakdown"}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)]">
                {state.hasInspectedBill ? (
                  <>
                    <span>{formatPaise(state.totals.grandTotalPaise)}</span>
                    <ChevronUp className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    <span>{formatPaise(state.totals.itemsSubtotalPaise)} + fees</span>
                    <ChevronDown className="h-4 w-4" />
                  </>
                )}
              </span>
            </button>

            {state.hasInspectedBill && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3.5 space-y-2 text-sm">
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>Item total</span>
                  <span>{formatPaise(state.totals.itemsSubtotalPaise)}</span>
                </div>
                <div className="flex justify-between text-[var(--ink-secondary)]">
                  <span>Delivery partner fee</span>
                  <span>{formatPaise(state.totals.deliveryFeePaise)}</span>
                </div>
                {scenario.variables.packagingFeePaise > 0 && (
                  <div className="flex justify-between text-[var(--ink-secondary)]">
                    <span>Packaging charges</span>
                    <span>{formatPaise(state.totals.packagingFeePaise)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 font-semibold text-[var(--ink-primary)]">
                  <span>To pay (simulated)</span>
                  <span
                    className={
                      state.totals.grandTotalPaise > scenario.variables.maxTotalPaise
                        ? "text-[var(--status-fail)]"
                        : "text-[var(--status-pass)]"
                    }
                  >
                    {formatPaise(state.totals.grandTotalPaise)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Payment Method Tiles */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
              <Wallet className="h-3.5 w-3.5" />
              <span>Payment method</span>
            </h3>
            <div className="space-y-2">
              {scenario.variables.allowedPaymentOptions.map((opt: PaymentOption) => {
                const meta = PAYMENT_OPTION_LABELS[opt];
                const selected = state.selectedPaymentOption === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={state.submitted || busy}
                    onClick={() =>
                      onDispatch({ type: "SELECT_PAYMENT_OPTION", paymentOption: opt })
                    }
                    aria-pressed={selected}
                    className={`flex w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border px-3.5 py-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]"
                        : "border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--ink-primary)]">{meta.label}</p>
                      <p className="text-xs text-[var(--ink-muted)]">{meta.note}</p>
                    </div>
                    <span
                      className={`h-4 w-4 shrink-0 rounded-full border ${
                        selected
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                          : "border-[var(--border-strong)]"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Checkout Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
            <div>
              <p className="text-xs text-[var(--ink-muted)]">Practice checkout</p>
              <p className="text-base font-semibold text-[var(--ink-primary)]">
                {state.hasInspectedBill
                  ? formatPaise(state.totals.grandTotalPaise)
                  : `${formatPaise(state.totals.itemsSubtotalPaise)} + fees`}
              </p>
            </div>

            <button
              type="button"
              disabled={state.submitted || busy}
              onClick={() => onDispatch({ type: "SUBMIT_ORDER" })}
              className="btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{copy.placeSimOrder}</span>
              )}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
