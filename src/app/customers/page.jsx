"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Edit2Icon, MapPinIcon, SearchIcon, UsersIcon } from "@/app/components/ui/icons";

import { getCustomers, updateCustomer } from "@/service/customerApi";
import { getErrorMessage } from "@/utils/errorMessage";
import { formatCurrency, plural } from "@/utils/format";
import PageLoader from "../components/ui/Loader";
import PlacePicker, { markPlacesChanged } from "../components/places/PlacePicker";
import PhoneInput from "../components/ui/PhoneInput";
import { setQueryData, useQuery } from "@/utils/queryCache";
import {
  Avatar,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Field,
  IconButton,
  Input,
  Page,
  PageHeader,
  Select,
  Sheet,
  cn,
  inputClass,
} from "../components/ui/kit";

const PAGE_SIZE = 30;
const emptyForm = { name: "", phone: "", place: "", gpayNames: "" };

// GPay names are typed comma-separated; the API keeps a list.
const splitNames = (text) => String(text || "").split(",").map((name) => name.trim()).filter(Boolean);

const sorters = {
  recent: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  due: (a, b) => Number(b.totalDue || 0) - Number(a.totalDue || 0),
  name: (a, b) => String(a.name || "").localeCompare(String(b.name || "")),
  orders: (a, b) => Number(b.totalOrders || 0) - Number(a.totalOrders || 0),
};

export default function CustomersPage() {
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [show, setShow] = useState("all");
  const [sort, setSort] = useState("recent");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Cached between visits; refreshed after orders or payments change.
  const { data, loading, error: loadError } = useQuery("customers", async () => (await getCustomers()) || [], {
    staleTime: 15000,
  });
  const customers = useMemo(() => data || [], [data]);
  const setCustomers = (updater) => setQueryData("customers", (current) => updater(current || []));

  const counts = useMemo(
    () => ({
      all: customers.length,
      due: customers.filter((customer) => Number(customer.totalDue || 0) > 0).length,
      balance: customers.filter((customer) => Number(customer.customerCreditBalance || 0) > 0).length,
      nophone: customers.filter((customer) => !String(customer.phone || "").trim()).length,
    }),
    [customers],
  );

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();

    return customers
      .filter((customer) => {
        if (show === "due" && Number(customer.totalDue || 0) <= 0) return false;
        if (show === "balance" && Number(customer.customerCreditBalance || 0) <= 0) return false;
        if (show === "nophone" && String(customer.phone || "").trim()) return false;

        return (
          !term ||
          [customer.name, customer.phone, customer.place, ...(customer.gpayNames || [])].filter(Boolean).join(" ").toLowerCase().includes(term)
        );
      })
      .sort(sorters[sort]);
  }, [customers, search, show, sort]);

  const totalDue = useMemo(
    () => customers.reduce((sum, customer) => sum + Number(customer.totalDue || 0), 0),
    [customers],
  );

  const openEdit = (customer) => {
    setEditingCustomer(customer);
    setForm({ name: customer.name || "", phone: customer.phone || "", place: customer.place || "", gpayNames: (customer.gpayNames || []).join(", ") });
  };

  const closeEdit = () => {
    if (saving) {
      return;
    }

    setEditingCustomer(null);
    setForm(emptyForm);
  };

  const handleSave = async (event) => {
    event?.preventDefault();

    if (!editingCustomer?._id) {
      return;
    }

    if (!form.name.trim()) {
      toast.error("Enter the customer's name.");
      return;
    }

    try {
      setSaving(true);
      const updatedCustomer = await updateCustomer(editingCustomer._id, {
        name: form.name.trim(),
        phone: form.phone.trim(),
        place: form.place.trim(),
        gpayNames: splitNames(form.gpayNames),
      });

      setCustomers((current) =>
        // Name/phone/place changed; keep the worked-out totals.
        current.map((customer) => (customer._id === updatedCustomer._id ? { ...customer, ...updatedCustomer, totalDue: customer.totalDue } : customer)),
      );
      if (form.place.trim().toLowerCase() !== String(editingCustomer.place || "").trim().toLowerCase()) {
        // Their orders moved to the new place too.
        markPlacesChanged();
      }
      toast.success("Customer updated");
      setEditingCustomer(null);
      setForm(emptyForm);
    } catch (error) {
      console.error(error);
      toast.error(getErrorMessage(error, "Couldn't save the customer. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const updateList = (setter) => (value) => {
    setter(value);
    setVisible(PAGE_SIZE);
  };

  if (loading) {
    return <PageLoader variant="list" label="Loading customers" />;
  }

  if (loadError && customers.length === 0) {
    return (
      <Page>
        <PageHeader title="Customers" />
        <Card>
          <EmptyState title="Couldn't load customers" text={getErrorMessage(loadError, "Check your internet and try again.")} />
        </Card>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title="Customers"
        subtitle={`${plural(customers.length, "customer")} · ${formatCurrency(totalDue)} to collect`}
        actions={
          <Button href="/places" variant="secondary" size="sm" icon={MapPinIcon}>
            Places
          </Button>
        }
      />

      <label className="relative block">
        <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-subtle" size={18} />
        <input
          type="search"
          value={search}
          onChange={(event) => updateList(setSearch)(event.target.value)}
          placeholder="Search name, phone or place"
          className={cn(inputClass, "pl-10")}
        />
      </label>

      <div className="flex items-center gap-2">
        <ChipGroup
          className="min-w-0 flex-1"
          value={show}
          onChange={updateList(setShow)}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "due", label: "Owes money", count: counts.due },
            { value: "balance", label: "Has advance", count: counts.balance },
            { value: "nophone", label: "No phone", count: counts.nophone },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3 px-1">
        <span className="text-sm text-muted">{filteredCustomers.length} shown</span>
        <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-muted">
          Sort
          <Select
            value={sort}
            onChange={(event) => updateList(setSort)(event.target.value)}
            className="h-9 w-auto rounded-lg py-0 text-sm"
          >
            <option value="recent">Newest first</option>
            <option value="due">Most due</option>
            <option value="orders">Most orders</option>
            <option value="name">Name A–Z</option>
          </Select>
        </label>
      </div>

      {filteredCustomers.length === 0 ? (
        <Card>
          <EmptyState
            icon={UsersIcon}
            title="No customers found"
            text={
              search
                ? "Try a different name, phone or place."
                : show === "nophone"
                  ? "Everyone has a phone number saved."
                  : "Customers are added when you create a delivery."
            }
          />
        </Card>
      ) : (
        <Card as="ul" className="divide-y divide-line overflow-hidden">
          {filteredCustomers.slice(0, visible).map((customer) => {
            const due = Number(customer.totalDue || 0);
            const balance = Number(customer.customerCreditBalance || 0);

            return (
              <li key={customer._id} className="flex items-center">
                <Link
                  href={`/customers/${customer._id}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 transition hover:bg-surface-2"
                >
                  <Avatar name={customer.name} tone={due > 0 ? "danger" : balance > 0 ? "accent" : "brand"} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{customer.name || "Unknown customer"}</p>
                    <p className="truncate text-sm text-muted">
                      {[customer.place, customer.phone, `${customer.totalOrders || 0} order${Number(customer.totalOrders) === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="min-w-22 shrink-0 pr-1 text-right">
                    {due > 0 ? (
                      <>
                        <p className="tabular font-bold text-danger">{formatCurrency(due)}</p>
                        <p className="text-xs text-subtle">due</p>
                      </>
                    ) : balance > 0 ? (
                      <>
                        <p className="tabular font-bold text-accent">{formatCurrency(balance)}</p>
                        <p className="text-xs text-subtle">advance</p>
                      </>
                    ) : (
                      <p className="text-sm text-subtle">No due</p>
                    )}
                  </div>
                </Link>
                <IconButton
                  icon={Edit2Icon}
                  label={`Edit ${customer.name || "customer"}`}
                  variant="ghost"
                  size="sm"
                  className="mx-2"
                  onClick={() => openEdit(customer)}
                />
              </li>
            );
          })}
        </Card>
      )}

      {visible < filteredCustomers.length && (
        <Button variant="secondary" block onClick={() => setVisible((count) => count + PAGE_SIZE)}>
          Show more ({filteredCustomers.length - visible} left)
        </Button>
      )}

      <Sheet
        open={Boolean(editingCustomer)}
        onClose={closeEdit}
        dismissable={!saving}
        title="Edit customer"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" size="lg" onClick={closeEdit} disabled={saving}>
              Cancel
            </Button>
            <Button size="lg" onClick={handleSave} loading={saving}>
              Save
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field label="Name">
            <Input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Customer name"
              required
            />
          </Field>
          <Field label="Phone" optional>
            <PhoneInput
              value={form.phone}
              onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              onPick={({ phone }) => setForm((current) => ({ ...current, phone }))}
              placeholder="Mobile number"
            />
          </Field>
          <PlacePicker
            value={form.place}
            optional
            onChange={(place) => setForm((current) => ({ ...current, place }))}
          />
          <Field label="GPay name" optional hint="Name their GPay money comes under, e.g. MUHAMMED RAHIM K. More than one: separate with a comma.">
            <Input
              value={form.gpayNames}
              onChange={(event) => setForm((current) => ({ ...current, gpayNames: event.target.value }))}
              placeholder="Name shown in GPay"
              autoCapitalize="characters"
              autoComplete="off"
            />
          </Field>
          <button type="submit" hidden />
        </form>
      </Sheet>
    </Page>
  );
}
