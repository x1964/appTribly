"use client";

import { useState } from "react";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { TextField } from "@/components/ui/form";
import { COUNTRIES, countryLabel } from "@/lib/countries";

const COUNTRY_OPTIONS = COUNTRIES.map((country) => ({
  value: country.code,
  label: country.name,
}));

const CITY_HINT =
  "A city or general area only — never a full private address. English or Arabic is fine.";

/**
 * Country and city, edited together.
 *
 * The pair is one decision, not two fields: a city belongs to the country the
 * member selected. When the country changes, a city that was saved for the
 * previous country is cleared rather than silently kept as an invalid pair, and
 * a polite note says why. Switching back to the original country restores the
 * original city, so an accidental change is not destructive.
 *
 * The country is a searchable listbox backed by the complete ISO 3166-1 alpha-2
 * dataset (`src/lib/countries.ts`); the city remains free text because Tribly has
 * no canonical worldwide city dataset. The only city catalogue in the product is
 * the IRL product configuration, which is intentionally Egypt-specific and must
 * not be treated as a profile location authority.
 */
export function LocationFields({
  defaultCountry,
  defaultCity,
  showCountry = true,
  countryRequired = false,
  cityRequired = false,
  countryError,
  cityError,
}: {
  defaultCountry: string;
  defaultCity: string;
  showCountry?: boolean;
  countryRequired?: boolean;
  cityRequired?: boolean;
  countryError?: string;
  cityError?: string;
}) {
  const [country, setCountry] = useState(defaultCountry);
  const [city, setCity] = useState(defaultCity);
  const [cityCleared, setCityCleared] = useState(false);

  function handleCountryChange(next: string) {
    if (next === country) return;

    if (next === defaultCountry && cityCleared) {
      // The member returned to the country the saved city belongs to. Restore
      // the value rather than making them type it again.
      setCity(defaultCity);
      setCityCleared(false);
    } else if (city.trim()) {
      setCity("");
      setCityCleared(true);
    }

    setCountry(next);
  }

  const countryName = countryLabel(country);
  const clearNotice = cityCleared
    ? countryName
      ? `We cleared the city because the country changed to ${countryName}. Enter your city again, or leave it empty.`
      : "We cleared the city because the country was removed. Choose a country, then enter your city."
    : null;

  return (
    <>
      {showCountry ? (
        <SearchableSelect
          id="country"
          name="country"
          label="Country"
          options={COUNTRY_OPTIONS}
          defaultValue={defaultCountry}
          placeholder="Search for your country"
          required={countryRequired}
          error={countryError}
          onChange={handleCountryChange}
        />
      ) : null}

      <TextField
        id="city"
        name="city"
        label="City or area"
        value={city}
        onChange={(event) => {
          setCity(event.currentTarget.value);
          // The notice explains why the field is empty. As soon as the member
          // starts answering it again, it has done its job.
          setCityCleared(false);
        }}
        required={cityRequired}
        maxLength={80}
        autoComplete="off"
        dir="auto"
        error={cityError}
        hint={CITY_HINT}
      />

      {clearNotice ? (
        <p className="-mt-1 text-xs font-medium text-amber-700" role="status" aria-live="polite">
          {clearNotice}
        </p>
      ) : null}
    </>
  );
}
