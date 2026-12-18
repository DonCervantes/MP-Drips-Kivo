/**
 * Plantillas de escrow: valores iniciales para los campos del formulario.
 * Las etiquetas visibles viven en translations (t.templates.items).
 */

export const ESCROW_TEMPLATES = [
  {
    key: 'product',
    values: {
      title: '',
      description: '',
      milestoneDesc: '',
    },
  },
  {
    key: 'service',
    values: {
      milestoneDesc: '',
    },
  },
  {
    key: 'freelance',
    values: {
      milestoneDesc: '',
    },
  },
  {
    key: 'vehicle',
    values: {
      milestoneDesc: '',
    },
  },
]

/** Aplica una plantilla sobre el formulario actual (sin pisar lo escrito salvo la plantilla) */
export function applyEscrowTemplate(template, t, currentForm) {
  const labels = t?.templates?.items ?? []
  const label = labels.find(i => i.key === template.key)
  if (!label) return currentForm

  return {
    ...currentForm,
    title:           currentForm.title           || label.titleDefault           || '',
    description:     currentForm.description     || label.descriptionDefault     || '',
    milestoneDesc:   label.milestoneDefault      || currentForm.milestoneDesc   || '',
  }
}
