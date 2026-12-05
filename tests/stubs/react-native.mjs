export const Platform = {
  OS: 'web',
  select: (obj) => obj.web ?? obj.default,
};
