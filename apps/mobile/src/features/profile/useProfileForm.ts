import { useCallback, useState } from 'react';

import { validateProfile, type FieldErrors, type ProfileFormValues } from './schema';

export function useProfileForm(initial: ProfileFormValues) {
  const [values, setValues] = useState<ProfileFormValues>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});

  const onChange = useCallback(<K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  }, []);

  const validate = useCallback(
    (fields?: readonly (keyof ProfileFormValues)[]) => {
      const result = validateProfile(values, fields ? [...fields] : undefined);
      setErrors(result.ok ? {} : result.errors);
      return result;
    },
    [values],
  );

  return { values, errors, onChange, validate, reset: setValues };
}
